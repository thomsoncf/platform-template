// Copyright (c) 2022 Cloudflare, Inc.
// Licensed under the APACHE LICENSE, VERSION 2.0 license found in the LICENSE file or at http://www.apache.org/licenses/LICENSE-2.0

import { Hono } from 'hono';

import { FetchTable, Initialize, CreateProject, GetProjectBySubdomain, UpdateProject } from './db';
import type { Env } from './env';
import {
  DeleteScriptInDispatchNamespace,
  GetScriptsInDispatchNamespace,
  PutScriptInDispatchNamespace,
  CreateAssetUploadSession,
  UploadAssetFiles,
  calculateFileHash,
  type AssetManifest,
  type AssetFile,
} from './resource';
import { handleDispatchError, withDb } from './router';
import { renderPage, BuildTable, BuildWebsitePage } from './render';
import { Project } from './types';
import { D1QB } from 'workers-qb';

const app = new Hono<{ Bindings: Env; Variables: { db: D1QB } }>();

// Auto-initialization flag - tracks if DB has been initialized
let isInitialized = false;

/**
 * Automatically initialize database schema on first request
 */
async function autoInitializeDatabase(db: D1QB): Promise<void> {
  if (isInitialized) {
    return; // Already initialized in this worker instance
  }
  
  try {
    console.log('🔍 Checking database initialization...');
    
    // Check if projects table exists by trying to query it
    const tableCheck = await db.fetchOne({
      tableName: 'sqlite_master',
      fields: 'name',
      where: {
        conditions: 'type = ? AND name = ?',
        params: ['table', 'projects']
      }
    });
    
    if (!tableCheck.results) {
      console.log('🗄️  Creating database schema...');
      
      // Create projects table
      await db.createTable({
        tableName: 'projects',
        schema: 'id TEXT PRIMARY KEY, name TEXT NOT NULL, subdomain TEXT UNIQUE NOT NULL, custom_hostname TEXT, script_content TEXT NOT NULL, created_on TEXT NOT NULL, modified_on TEXT NOT NULL',
        ifNotExists: true
      });
      
      console.log('✅ Database schema created successfully');
    } else {
      console.log('✅ Database schema already exists');
    }
    
    isInitialized = true;
    
  } catch (error) {
    console.error('❌ Database initialization error:', error);
    // Don't throw - let the app continue, it might work anyway
    // Set flag to true to avoid repeated attempts
    isInitialized = true;
  }
}

// Enhanced withDb middleware that includes auto-initialization
const withDbAndInit = async (c: any, next: any) => {
  // First apply the original withDb middleware
  await withDb(c, async () => {
    // Auto-initialize database on first request
    if (!isInitialized && c.var.db) {
      await autoInitializeDatabase(c.var.db);
    }
    await next();
  });
};

// Project routing middleware - handles both subdomains and custom hostnames
app.use('*', withDbAndInit, async (c, next) => {
  const builderDomain = c.env.BUILDER_DOMAIN || 'workersforplatforms.demoflair.com';
  const appsDomain = c.env.APPS_DOMAIN || 'workersforplatforms.demoflair.com';
  const url = new URL(c.req.url);
  const host = url.hostname;
  const path = url.pathname;

  let project: any = null;

  // Check if this is the builder domain (workersforplatforms.demoflair.com)
  if (host === builderDomain) {
    // This is the builder interface, continue to next middleware
    await next();
    return;
  }
  
  // Check if this is a request to the apps domain (*.workersforplatforms.demoflair.com)
  if (appsDomain && host.endsWith(`.${appsDomain}`)) {
    const subdomain = host.replace(`.${appsDomain}`, '');
    
    // Look up project by subdomain
    project = await GetProjectBySubdomain(c.var.db, subdomain);
  } 
  // Workers.dev routing: workername.workers.dev/projectname (fallback)
  else if (!builderDomain || !appsDomain) {
    if (path.startsWith('/') && path.length > 1) {
      const subdomain = path.substring(1).split('/')[0];
      
      // Skip common paths
      if (['admin', 'projects', 'upload', 'init', 'dispatch', 'favicon.ico'].includes(subdomain)) {
        await next();
        return;
      }
      
      // Look up project by subdomain
      project = await GetProjectBySubdomain(c.var.db, subdomain);
    }
  }

  if (project) {
    try {
      let requestToForward = c.req.raw;
      
      // For workers.dev routing (path-based), strip the project path
      const isAppsSubdomain = appsDomain && host.endsWith(`.${appsDomain}`);
      if (!isAppsSubdomain) {
        const subdomain = path.substring(1).split('/')[0];
        const newUrl = new URL(c.req.url);
        newUrl.pathname = path.substring(subdomain.length + 1) || '/';
        requestToForward = new Request(newUrl.toString(), {
          method: c.req.method,
          headers: c.req.raw.headers,
          body: c.req.raw.body
        });
      }

      // Deploy the project script to the dispatch namespace if it doesn't exist
      const worker = c.env.dispatcher.get(project.subdomain);
      return await worker.fetch(requestToForward);
    } catch (e) {
      // If worker doesn't exist, deploy it first
      await PutScriptInDispatchNamespace(c.env, project.subdomain, project.script_content);
      const worker = c.env.dispatcher.get(project.subdomain);
      
      let requestToForward = c.req.raw;
      const isAppsSubdomain = appsDomain && host.endsWith(`.${appsDomain}`);
      if (!isAppsSubdomain) {
        const subdomain = path.substring(1).split('/')[0];
        const newUrl = new URL(c.req.url);
        newUrl.pathname = path.substring(subdomain.length + 1) || '/';
        requestToForward = new Request(newUrl.toString(), {
          method: c.req.method,
          headers: c.req.raw.headers,
          body: c.req.raw.body
        });
      }
      
      return await worker.fetch(requestToForward);
    }
  }
  
  await next();
});

app.get('/favicon.ico', () => {
  return new Response();
});

/*
 * Main page - Build a website interface
 */
app.get('/', (c) => {
  const appsDomain = c.env.APPS_DOMAIN;
  return c.html(renderPage(BuildWebsitePage, { appsDomain }));
});

/*
 * Admin page - For debugging/management (hidden)
 */
app.get('/admin', withDbAndInit, async (c) => {
  let body = `
    <h2>DB Tables</h2>`;

  /*
    * DB data
    */
  try {
    body += BuildTable('projects', await FetchTable(c.var.db, 'projects'));
  } catch (e) {
    body += '<div>No DB data. Database will auto-initialize on first project creation.</div>';
  }

  /*
    * Dispatch Namespace data
    */
  try {
    const scripts = await GetScriptsInDispatchNamespace(c.env);
    body += '</br><h2>Dispatch Namespace</h2>';
    body += BuildTable(c.env.DISPATCH_NAMESPACE_NAME, scripts);
  } catch (e) {
    console.log(JSON.stringify(e, Object.getOwnPropertyNames(e)));
    body += `<div>Dispatch namespace "${c.env.DISPATCH_NAMESPACE_NAME}" was not found.</div>`;
  }

  return c.html(renderPage(body));
});

/*
 * Initialize example data (now optional since auto-init handles schema)
 */
app.get('/init', withDbAndInit, async (c) => {
  const scripts = await GetScriptsInDispatchNamespace(c.env);
  await Promise.all(scripts.map(async (script) => DeleteScriptInDispatchNamespace(c.env, script.id)));
  await Initialize(c.var.db);
  return Response.redirect(c.req.url.replace('/init', ''));
});

/*
 * Create a new project
 */ 
app.post('/projects', withDbAndInit, async (c) => {
  try {
    const { name, subdomain, script_content, assets } = await c.req.json();
    
    // Validate input
    if (!name || !subdomain || !script_content) {
      return c.text('Missing required fields: name, subdomain, script_content', 400);
    }
    
    // Validate subdomain format
if (!/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(subdomain)) {
  return c.text('Subdomain must only contain lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen', 400);
}
    
    // Extract asset names for storage
    const assetNames = assets && Array.isArray(assets) && assets.length > 0
      ? JSON.stringify(assets.map(a => a.path))
      : undefined;
    
    // Check if subdomain already exists
    const existingProject = await GetProjectBySubdomain(c.var.db, subdomain);
    
    if (existingProject) {
      // Update existing project
      await UpdateProject(c.env.DB, existingProject.id, {
        name,
        script_content,
        assets: assetNames,
        modified_on: new Date().toISOString(),
      });
    } else {
      // Create new project
      const project: Project = {
        id: `project-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name,
        subdomain,
        script_content,
        assets: assetNames,
        created_on: new Date().toISOString(),
        modified_on: new Date().toISOString(),
      };
      
      await CreateProject(c.var.db, project);
    }
    
    let assetCompletionToken: string | undefined;
    
    // Handle asset uploads if provided
    if (assets && Array.isArray(assets) && assets.length > 0) {
      try {
        // Build manifest
        const manifest: AssetManifest = {};
        const assetFiles: AssetFile[] = [];
        
        for (const asset of assets) {
          const hash = await calculateFileHash(asset.content);
          manifest[asset.path] = {
            hash,
            size: asset.size,
          };
          assetFiles.push({
            path: asset.path,
            content: asset.content,
            hash,
            size: asset.size,
          });
        }
        
        // Create upload session
        const session = await CreateAssetUploadSession(c.env, subdomain, manifest);
        
        console.log('Upload session response:', JSON.stringify(session));
        
        // Check if files need to be uploaded (buckets will be present and non-empty)
        if (session.buckets && session.buckets.length > 0) {
          // Files need to be uploaded - filter to only upload what's in buckets
          const filesToUpload = assetFiles.filter(file => 
            session.buckets!.some(bucket => bucket.includes(file.hash))
          );
          
          console.log(`Uploading ${filesToUpload.length} files out of ${assetFiles.length} total`);
          
          if (filesToUpload.length > 0 && session.jwt) {
            // Upload the files using the upload token
            const uploadResult = await UploadAssetFiles(c.env, session.jwt, filesToUpload);
            console.log('Upload result:', JSON.stringify(uploadResult));
            
            // The result JWT is the completion token
            assetCompletionToken = uploadResult.jwt;
            
            if (assetCompletionToken) {
              console.log('Got completion token after upload');
            } else {
              console.error('ERROR: Upload succeeded but no JWT in result!');
            }
          }
        } else if (session.jwt) {
          // No buckets means all files already exist
          // The JWT is already a completion token
          assetCompletionToken = session.jwt;
          console.log('All files already exist, using JWT as completion token');
        } else {
          console.warn('No JWT received from upload session');
        }
      } catch (assetError) {
        console.error('Error uploading assets:', assetError);
        return c.text(`Failed to upload assets: ${assetError instanceof Error ? assetError.message : 'Unknown error'}`, 500);
      }
    }
    
    // Deploy/update script in dispatch namespace (overwrites if exists)
    if (assetCompletionToken) {
      console.log('Deploying with asset completion token:', assetCompletionToken.substring(0, 20) + '...');
    } else {
      console.log('Deploying without assets');
    }
    
    const deployResponse = await PutScriptInDispatchNamespace(c.env, subdomain, script_content, assetCompletionToken);
    
    if (!deployResponse.ok) {
      const errorText = await deployResponse.text();
      console.error('Script deployment failed:', errorText);
      return c.text(`Failed to deploy script: ${errorText}`, 500);
    }
    
    const deployResult = await deployResponse.json() as any;
    console.log('Script deployed successfully:', JSON.stringify(deployResult, null, 2));
    
    if (assetCompletionToken && !deployResult.result?.has_assets) {
      console.error('WARNING: Asset completion token provided but has_assets is false!');
    }
    
    return c.text(existingProject ? 'Project updated successfully' : 'Project created successfully', existingProject ? 200 : 201);
  } catch (error) {
    console.error('Error creating project:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return c.text(`Internal server error: ${errorMessage}`, 500);
  }
});

export default app;