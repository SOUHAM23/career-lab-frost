import assert from 'node:assert/strict';
let handler;
globalThis.Deno={serve:f=>handler=f,env:{get:name=>({SUPABASE_URL:'https://unit.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-private-role',SUPABASE_ANON_KEY:'test-anon'}[name])}};
let lastAuth=null, lookupMode='normal';
globalThis.fetch=async(url,opts)=>{
  const body=JSON.parse(opts.body);
  if(url.endsWith('career_lab_username_lookup')){
    assert.equal(opts.headers.Authorization,'Bearer test-private-role');
    if(lookupMode==='limited')return Response.json([{allowed:false,email:null}]);
    return Response.json([{allowed:true,email:body.p_username==='known_user'?'private-address@example.invalid':null}]);
  }
  if(url.includes('/auth/v1/token')){
    assert.equal(opts.headers.apikey,'test-anon');
    lastAuth=body;
    if(body.email==='private-address@example.invalid'&&body.password==='test-password')return Response.json({access_token:'access-test',refresh_token:'refresh-test',expires_in:3600,user:{id:'test-user',email:body.email},unneeded:'private-info'});
    return Response.json({msg:'Invalid login credentials'},{status:400});
  }
  throw Error('Unexpected fetch');
};
await import('./supabase/functions/username-login/index.ts');
const login=(username,password,origin='https://career-lab-frost.vercel.app')=>handler(new Request('https://unit.supabase.co/functions/v1/username-login',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({username,password})}));
let r=await login('KNOWN_USER','test-password');
assert.equal(r.status,200);let session=await r.json();assert.equal(session.user.id,'test-user');assert.equal(session.unneeded,undefined);assert.equal(lastAuth.email,'private-address@example.invalid');
r=await login('@KNOWN_USER','wrong');assert.equal(r.status,401);const wrong=await r.json();
r=await login('unknown_user','wrong');assert.equal(r.status,401);assert.deepEqual(await r.json(),wrong);assert.equal(JSON.stringify(wrong).includes('private-address'),false);
r=await login('known_user','test-password','https://appassets.androidplatform.net');assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://appassets.androidplatform.net');
r=await login('known_user','test-password','https://untrusted.invalid');assert.equal(r.status,403);
lookupMode='limited';r=await login('known_user','wrong');assert.equal(r.status,429);
console.log('Username edge tests passed: normalized username, password exchange, generic errors, private lookup, Android and web origins, rate limit.');
