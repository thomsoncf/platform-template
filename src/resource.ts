// Copyright (c) 2022 Cloudflare, Inc.
// Licensed under the APACHE LICENSE, VERSION 2.0 license found in the LICENSE file or at http://www.apache.org/licenses/LICENSE-2.0

import { Env } from './env';

const BaseURI = (env: Env) => `https://api.cloudflare.com/client/v4/accounts/${env.ACCOUNT_ID}/workers`;
const ScriptsURI = (env: Env) => `${BaseURI(env)}/dispatch/namespaces/${env.DISPATCH_NAMESPACE_NAME}/scripts`;
const MakeHeaders = (env: Env) => ({
  'Authorization': `Bearer ${env.DISPATCH_NAMESPACE_API_TOKEN}`,
});

export async function GetScriptsInDispatchNamespace(env: Env) {
  const data = (await (
    await fetch(ScriptsURI(env), {
      method: 'GET',
      headers: MakeHeaders(env),
    })
  ).json()) as { result: Array<{ id: string; modified_on: string; created_on: string }> };
  
  // The list endpoint returns minimal data, so fetch detailed info for each script
  const detailedScripts = await Promise.all(
    data.result.map(async (script) => {
      try {
        const detailResponse = await fetch(`${ScriptsURI(env)}/${script.id}`, {
          method: 'GET',
          headers: MakeHeaders(env),
        });
        
        if (!detailResponse.ok) {
          console.error(`Failed to fetch details for script ${script.id}: ${detailResponse.status}`);
          return script;
        }
        
        const detailData = await detailResponse.json() as any;
        
        // Flatten the structure - if the response has nested data, flatten it
        if (detailData && detailData.result) {
          const result = detailData.result;
          
          // If result has a 'script' property that's an object, merge it with top-level properties
          if (result.script && typeof result.script === 'object') {
            const { script: scriptDetails, ...topLevel } = result;
            // Merge top-level properties with script details, script details take precedence
            return { ...topLevel, ...scriptDetails };
          }
          
          return result;
        }
        return script;
      } catch (e) {
        console.error(`Failed to fetch details for script ${script.id}:`, e);
        return script;
      }
    })
  );
  
  return detailedScripts;
}

// Types for asset upload
export interface AssetManifest {
  [path: string]: {
    hash: string;
    size: number;
  };
}

export interface AssetFile {
  path: string;
  content: string; // base64 encoded
  hash: string;
  size: number;
}

export interface UploadSessionResponse {
  jwt?: string;
  buckets?: Array<string[]>;
}

/**
 * Calculate SHA-256 hash of file content and return as 32-character hex string
 * @param content - Base64 encoded string or Uint8Array of file content
 */
export async function calculateFileHash(content: string | Uint8Array): Promise<string> {
  let data: Uint8Array;
  
  if (typeof content === 'string') {
    // Decode base64 to bytes for proper hashing
    const binaryString = atob(content);
    data = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      data[i] = binaryString.charCodeAt(i);
    }
  } else {
    data = content;
  }
  
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  // Return first 32 characters
  return hashHex.substring(0, 32);
}

/**
 * Create an asset upload session
 */
export async function CreateAssetUploadSession(
  env: Env,
  scriptName: string,
  manifest: AssetManifest
): Promise<UploadSessionResponse> {
  const url = `${ScriptsURI(env)}/${scriptName}/assets-upload-session`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      ...MakeHeaders(env),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ manifest }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to create upload session: ${error}`);
  }

  const data = await response.json() as any;
  return data.result || data;
}

/**
 * Upload asset files
 * Files must be uploaded as base64-encoded content
 */
export async function UploadAssetFiles(
  env: Env,
  uploadToken: string,
  files: AssetFile[]
): Promise<{ jwt: string }> {
  const url = `${BaseURI(env)}/assets/upload?base64=true`;
  const formData = new FormData();

  // Add each file to the form data with base64 content
  // CRITICAL: The field name MUST be the file hash, not the path!
  // From Cloudflare docs: -F "hash=base64content"
  for (const file of files) {
    formData.append(
      file.hash,      // Field name is the hash
      file.content    // Send base64 string directly
    );
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${uploadToken}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to upload files: ${error}`);
  }

  const data = await response.json() as any;
  console.log('Asset upload API response:', JSON.stringify(data));
  
  // Return the result object if it exists, otherwise return data
  // The JWT should be at data.result.jwt or data.jwt
  const result = data.result || data;
  console.log('Extracted result:', JSON.stringify(result));
  
  return result;
}

export async function PutScriptInDispatchNamespace(
  env: Env,
  scriptName: string,
  scriptContent: string,
  assetCompletionToken?: string
): Promise<Response> {
  const scriptFileName = `${scriptName}.mjs`;

  const formData = new FormData();
  const metadata: any = {
    main_module: scriptFileName,
    compatibility_date: '2025-11-07',
  };

  // Add assets configuration if completion token is provided
  if (assetCompletionToken) {
    // The assets object must ONLY contain the JWT completion token
    metadata.assets = {
      jwt: assetCompletionToken,
    };
    // Add assets binding so the worker can access them via env.ASSETS
    metadata.bindings = [
      {
        name: 'ASSETS',
        type: 'assets',
      },
    ];
  }

  console.log('Deploying script with metadata:', JSON.stringify(metadata, null, 2));

  formData.append('metadata', new File([JSON.stringify(metadata)], 'metadata.json', { type: 'application/json' }));
  formData.append('script', new File([scriptContent], scriptFileName, { type: 'application/javascript+module' }));

  return await fetch(`${ScriptsURI(env)}/${scriptName}`, {
    method: 'PUT',
    body: formData,
    headers: {
      ...MakeHeaders(env),
    },
  });
}

export async function DeleteScriptInDispatchNamespace(env: Env, scriptName: string): Promise<Response> {
  return await fetch(`${ScriptsURI(env)}/${scriptName}`, {
    method: 'DELETE',
    headers: MakeHeaders(env),
  });
}
