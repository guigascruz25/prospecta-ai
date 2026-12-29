import { mkdirSync, writeFileSync } from 'node:fs';
import { env } from '../src/lib/config';
import { connectInstagram } from '../src/features/instagram-connect';
import { sqlite } from '../src/db';

// Read-only check: finds the account behind the saved token and reads the inbox. Sends nothing.
try {
  const found=await connectInstagram(undefined);
  const evidence={ok:true,username:found.username,apiHost:found.host,apiVersion:env.INSTAGRAM_GRAPH_VERSION,conversationsReadable:true,inboundMode:env.INSTAGRAM_INBOUND_MODE,checkedAt:new Date().toISOString()};
  mkdirSync('logs/qa',{recursive:true});
  writeFileSync('logs/qa/instagram-check.json',JSON.stringify(evidence,null,2));
  console.log(JSON.stringify(evidence));
} catch(error) {
  console.error(error instanceof Error?error.message:'Falha na conexão Instagram.');
  process.exitCode=1;
} finally {sqlite.close();}
