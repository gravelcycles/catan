/* Adapter seam. Remote ingestion is off until a provider documents an authorized interface (docs/PROVIDERS.md). */
'use strict';
const P=require('./project');
const ADAPTERS=[{id:'colonist-history-v0',kind:'local-file',enabled:true},{id:'project-v1',kind:'local-file',enabled:true},{id:'position-v1',kind:'local-file',enabled:true},{id:'position-legacy',kind:'local-file',enabled:true},{id:'manual',kind:'manual',enabled:true},{id:'remote-provider',kind:'remote',enabled:false,reason:'No authorized source supplies moves. Terms, scopes, retention, revocation and contract tests must be in place first.'}];
async function fetchRemote(){const e=new Error(ADAPTERS.at(-1).reason);e.code='REMOTE_DISABLED';throw e}
module.exports={ADAPTERS,inspect:P.inspect,decode:P.open,fetchRemote};
