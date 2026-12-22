// Public password exchange; the account-email mapping never leaves the server
// unless Supabase Auth successfully authenticates the account.
const allowedOrigins = new Set(["https://career-lab-frost.vercel.app","https://appassets.androidplatform.net"]);
const usernamePattern = /^[a-z0-9][a-z0-9_]{2,23}$/;
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = new Headers({"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type"});
  if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin",origin);
  const respond = (status: number, body: object) => new Response(JSON.stringify(body),{status,headers});
  if(origin && !allowedOrigins.has(origin)) return respond(403,{message:"Origin not allowed"});
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST") return respond(405,{message:"Method not allowed"});
  const invalid = () => respond(401,{code:"invalid_credentials",message:"Incorrect username or password."});
  try {
    const contentLength = Number(req.headers.get("content-length")||"0");
    if(contentLength>8192) return respond(413,{message:"Request too large"});
    // Bound streamed input as well as declared size.
    let size=0;const chunks:Uint8Array[]=[];
    const reader=req.body?.getReader();
    if(!reader) return invalid();
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>8192){await reader.cancel();return respond(413,{message:"Request too large"});}chunks.push(value);
    }
    const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.byteLength;}
    let body;try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return invalid()}
    const username=typeof body?.username==="string"?body.username.trim().replace(/^@/,"").toLowerCase():"";
    const password=body?.password;
    if(!usernamePattern.test(username)||typeof password!=="string"||!password||password.length>1024)return invalid();
    const base=Deno.env.get("SUPABASE_URL");
    const role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anon=Deno.env.get("SUPABASE_ANON_KEY");
    if(!base||!role||!anon)return respond(503,{message:"Sign-in temporarily unavailable."});
    const lookup = await fetch(base+"/rest/v1/rpc/career_lab_username_lookup",{
      method:"POST",headers:{apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"},
      body:JSON.stringify({p_username:username}),signal:AbortSignal.timeout(8000)
    });
    if(!lookup.ok)return respond(503,{message:"Sign-in temporarily unavailable."});
    const row=(await lookup.json())?.[0];
    if(!row?.allowed)return respond(429,{message:"Too many attempts. Try again in a minute."});
    // Unknown usernames also make a password grant (to a reserved, nonexistent
    // address), so the public endpoint does not expose username availability.
    const email=typeof row.email==="string"&&row.email?row.email:"frost-missing-"+username+"@example.invalid";
    const auth=await fetch(base+"/auth/v1/token?grant_type=password",{
      method:"POST",headers:{apikey:anon,"Content-Type":"application/json"},
      body:JSON.stringify({email,password}),signal:AbortSignal.timeout(10000)
    });
    if(auth.status===429)return respond(429,{message:"Too many attempts. Try again later."});
    if(!auth.ok||!row.email)return invalid();
    const session=await auth.json();
    if(!session?.access_token||!session?.refresh_token||!session?.user?.id)return invalid();
    return respond(200,{access_token:session.access_token,refresh_token:session.refresh_token,expires_in:session.expires_in,user:{id:session.user.id,email:session.user.email}});
  } catch {
    // Never log credentials or return backend responses.
    return respond(503,{message:"Sign-in temporarily unavailable."});
  }
});
