// خادم بلا مكتبات خارجية: يقدّم مجلد public ويخفي مفتاح TMDB
const http=require("http"), fs=require("fs"), path=require("path");
const KEY=process.env.TMDB_API_KEY, BASE=process.env.TMDB_BASE||"https://api.themoviedb.org/3";
const ROOT=path.join(__dirname,"public");
const TYPES={".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".mp4":"video/mp4",".webm":"video/webm",".svg":"image/svg+xml"};
const ALLOWED=/^\/(movie|tv)\/(popular|top_rated|now_playing|on_the_air|\d+(\/recommendations)?)$|^\/(discover|search|genre)\/(movie|tv)(\/list)?$|^\/search\/(multi|person)$|^\/person\/\d+$|^\/configuration\/(countries|languages)$/;
const json=(res,code,body)=>{res.writeHead(code,{"Content-Type":"application/json; charset=utf-8"});res.end(body)};
http.createServer(async(req,res)=>{
  const url=new URL(req.url,"http://x");
  if(url.pathname==="/api/status") return json(res,200,JSON.stringify({live:!!KEY}));
  if(url.pathname.startsWith("/api/")){
    const p=url.pathname.slice(4);
    if(!KEY||!ALLOWED.test(p)) return json(res,404,"{}");
    const q=new URLSearchParams();
    for(const k of ["query","page","sort_by","with_genres","with_origin_country","with_original_language","primary_release_year","first_air_date_year","vote_average.gte","vote_count.gte"]) if(url.searchParams.has(k)) q.set(k,url.searchParams.get(k));
    q.set("api_key",KEY); q.set("language","ar"); q.set("include_adult","false");
    const isTitle=/^\/(movie|tv)\/\d+$/.test(p);
    if(isTitle){q.set("append_to_response","credits,videos,watch/providers");q.set("include_video_language","ar,en,null")}
    if(p.startsWith("/person/")) q.set("append_to_response","combined_credits")
    try{
      const get=async()=>{const r=await fetch(`${BASE}${p}?${q}`,{signal:AbortSignal.timeout(8000)});return [r.status,await r.json()]};
      const [code,d]=await get();
      if(code===200&&(isTitle&&!d.overview||p.startsWith("/person/")&&!d.biography)){
        q.set("language","en-US");const [,en]=await get();d.overview=en.overview;d.biography=en.biography}
      return json(res,code,JSON.stringify(d))}
    catch{return json(res,502,"{}")}
  }
  const file=path.join(ROOT,url.pathname==="/"?"index.html":url.pathname);
  if(!file.startsWith(ROOT+path.sep)) return res.writeHead(403).end();
  fs.readFile(file,(err,data)=>{
    if(err) return res.writeHead(404).end();
    res.writeHead(200,{"Content-Type":(TYPES[path.extname(file)]||"application/octet-stream")+"; charset=utf-8"});res.end(data)});
}).listen(process.env.PORT||3000,()=>console.log("http://localhost:"+(process.env.PORT||3000)));
