
const app=document.getElementById("app");
const search=document.getElementById("search");
const suggest=document.getElementById("suggest");

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const img=(p,s)=>`https://image.tmdb.org/t/p/${s}${esc(p)}`;

const cache=new Map();

function api(path,params={}){
  const url="/api"+path+"?"+new URLSearchParams(params);
  if(!cache.has(url)){
    cache.set(url,fetch(url).then(r=>{
      if(!r.ok) throw new Error(r.status);
      return r.json();
    }).catch(e=>{
      cache.delete(url);
      throw e;
    }));
  }
  return cache.get(url);
}

const favs=()=>{
  try{return JSON.parse(localStorage.getItem("favs"))||[]}
  catch{return[]}
};

const names=type=>{
  const d=new Intl.DisplayNames(["ar"],{type});
  return (code,alt)=>{
    try{
      const n=d.of(code);
      return n===code?alt||code:n;
    }catch{return alt||code}
  };
};

const country=names("region");
const language=names("language");

const item=(x,type)=>({
  ...x,
  type:type||x.media_type,
  name:x.title||x.name,
  year:(x.release_date||x.first_air_date||"").slice(0,4),
  rating:+(x.vote_average||0).toFixed(1)
});

const items=(d,type)=>d.results.map(x=>item(x,type));

const href=t=>t.type==="person"
  ?`#/person/${t.id}`
  :`#/title/${t.type}/${t.id}`;

const card=t=>`
<a class="card" href="${href(t)}">
  <div class="poster" style="--h:265">
    ${esc(t.name)}
    ${t.poster_path||t.profile_path
      ?`<img src="${img(t.poster_path||t.profile_path,"w342")}" alt="${esc(t.name)}" loading="lazy">`
      :""}
  </div>
  <p>${esc(t.name)}${t.type==="person"?"":`<br>${esc(t.year)}، التقييم ${t.rating}`}</p>
</a>`;

const section=(h,list,cls="row")=>
  list.length
    ?`<section><h2>${h}</h2><div class="${cls}">${list.map(card).join("")}</div></section>`
    :"";

const note=(h,p)=>`<section><h2>${h}</h2><p class="note">${p}</p></section>`;

const opt=(v,l,cur)=>
  `<option value="${esc(v)}" ${String(cur??"")===String(v)?"selected":""}>${esc(l)}</option>`;

const trailer=d=>
  d.videos?.results?.find(v=>v.site==="YouTube"&&v.type==="Trailer"&&v.official)?.key;

const player=k=>
  `<iframe src="https://www.youtube-nocookie.com/embed/${esc(k)}" title="الإعلان الرسمي" allowfullscreen></iframe>`;


async function home(){
  const get=async(path,type)=>items(await api(path),type);

  const [now,air,popM,popT,topM,topT]=await Promise.all([
    get("/movie/now_playing","movie"),
    get("/tv/on_the_air","tv"),
    get("/movie/popular","movie"),
    get("/tv/popular","tv"),
    get("/movie/top_rated","movie"),
    get("/tv/top_rated","tv")
  ]);

  const mix=(a,b)=>a.flatMap((x,i)=>b[i]?[x,b[i]]:[x]).slice(0,20);

  const audience=items(
    await api("/discover/movie",{sort_by:"vote_count.desc"}),
    "movie"
  );

  const last=favs().at(-1);

  const forYou=last
    ?await get(`/${last.type}/${last.id}/recommendations`,last.type)
    :[];

  const f=popM.find(t=>t.backdrop_path&&t.overview)||popM[0];

  let hero="";

  if(f){
    const k=trailer(await api(`/movie/${f.id}`));

    const bg=f.backdrop_path
      ?` style="background:linear-gradient(0deg,var(--bg),transparent 70%),url('${img(f.backdrop_path,"w1280")}') center/cover"`
      :"";

    hero=`
    <div class="hero"${bg}>
      <h1>${esc(f.name)}</h1>
      <p>${esc((f.overview||"").slice(0,180))}</p>
      <div class="actions">
        <a class="btn" href="${href(f)}">اكتشف الآن</a>
        ${k?`<a class="btn ghost" href="${href(f)}">شاهد الإعلان</a>`:""}
      </div>
    </div>`;
  }

  return hero
    +section("أحدث الأفلام والمسلسلات",mix(now,air))
    +section("الأكثر شعبية",mix(popM,popT))
    +section("الأعلى تقييماً",mix(topM,topT))
    +section("اختيارات الجمهور",audience)
    +(forYou.length
      ?section("ترشيحات لك",forYou)
      :note("ترشيحات لك","أضف عملاً إلى المفضلة لتظهر لك ترشيحات مشابهة."));
}


async function browse(type,p){
  const q=p.get("q")||"";
  const page=+p.get("p")||1;
  const picked=(p.get("c")||"").split(",").filter(Boolean);

  const g=p.get("g");
  const y=p.get("y");
  const r=p.get("r");
  const l=p.get("l");

  const [genres,countries,languages]=await Promise.all([
    api(`/genre/${type}/list`),
    api("/configuration/countries"),
    api("/configuration/languages")
  ]);

  let list=[];
  let pages=1;
  let people=[];

  if(q){
    const d=await api(`/search/${type}`,{query:q,page});

    pages=d.total_pages;

    list=items(d,type).filter(t=>
      (!g||t.genre_ids?.includes(+g))&&
      (!y||t.year===y)&&
      (!r||t.rating>=+r)&&
      (!l||t.original_language===l)
    );

    if(picked.length){
      const origin=await Promise.all(list.map(async t=>
        t.origin_country||
        (await api(`/${type}/${t.id}`)).origin_country||
        []
      ));

      list=list.filter((t,i)=>
        origin[i].some(c=>picked.includes(c))
      );
    }

    if(page===1){
      people=items(await api("/search/person",{query:q}),"person");
    }

  }else{
    const base={page,sort_by:"popularity.desc"};

    if(g) base.with_genres=g;
    if(l) base.with_original_language=l;

    if(y){
      base[type==="movie"?"primary_release_year":"first_air_date_year"]=y;
    }

    if(r){
      base["vote_average.gte"]=r;
      base["vote_count.gte"]=50;
    }

    const res=await Promise.all(
      (picked.length?picked:[""]).map(c=>
        api(`/discover/${type}`,c?{...base,with_origin_country:c}:base)
      )
    );

    pages=Math.max(...res.map(d=>d.total_pages));

    const seen=new Map(
      res.flatMap(d=>items(d,type)).map(t=>[t.id,t])
    );

    list=[...seen.values()].sort((a,b)=>b.popularity-a.popularity);
  }

  pages=Math.min(pages,500);

  const url=n=>{
    const u=new URLSearchParams(p);
    u.set("p",n);
    return `#/browse/${type}?${u}`;
  };

  const all=countries.map(c=>[
    c.iso_3166_1,
    country(c.iso_3166_1,c.english_name)
  ]).sort((a,b)=>a[1].localeCompare(b[1],"ar"));

  return `
  <div class="filters" id="filters">
    <select name="type" aria-label="النوع">
      ${opt("movie","أفلام",type)}
      ${opt("tv","مسلسلات",type)}
    </select>

    <select name="g" aria-label="التصنيف">
      ${opt("","كل التصنيفات",g)}
      ${genres.genres.map(x=>opt(x.id,x.name,g)).join("")}
    </select>

    <input name="y" type="number" min="1900" max="2030"
      placeholder="السنة" value="${esc(y)}" aria-label="السنة">

    <select name="r" aria-label="التقييم">
      ${opt("","أي تقييم",r)}
      ${[5,6,7,8].map(n=>opt(n,n+" فأكثر",r)).join("")}
    </select>

    <select name="l" aria-label="اللغة">
      ${opt("","كل اللغات",l)}
      ${languages.map(x=>opt(x.iso_639_1,language(x.iso_639_1,x.english_name),l)).join("")}
    </select>

    <details>
      <summary>الدول (${picked.length})</summary>
      <input type="search" id="find" placeholder="ابحث عن دولة">
      <div id="countries">
        ${all.map(([c,n])=>`
          <label>
            <input type="checkbox" name="c" value="${c}" ${picked.includes(c)?"checked":""}>
            ${esc(n)}
          </label>
        `).join("")}
      </div>
      <button class="btn" id="apply">تطبيق</button>
    </details>

    <a class="btn ghost" href="#/browse/${type}">مسح الفلاتر</a>
  </div>`
  +section("أشخاص",people)
  +(section(q?`نتائج «${esc(q)}»`:type==="tv"?"المسلسلات":"الأفلام",list,"grid")
    ||note("لا توجد نتائج في هذه الصفحة","خفّف الفلاتر أو انتقل إلى صفحة أخرى."))
  +`
  <section class="actions">
    ${page>1?`<a class="btn ghost" href="${url(page-1)}">السابق</a>`:""}
    <span>صفحة ${page} من ${pages||1}</span>
    ${page<pages?`<a class="btn ghost" href="${url(page+1)}">التالي</a>`:""}
  </section>`;
}


// منصات المشاهدة المجانية والمرخصة

let offers={};

async function stage(type,id,name){
  let d={};

  try{
    d=await api(`/${type}/${id}/watch/providers`);
  }catch(e){
    console.error("Watch providers error:",e);
  }

  const results=d.results||{};
  const region=results.JO||results.US;

  const free=[
    ...(region?.free||[]),
    ...(region?.ads||[])
  ];

  const unique=[
    ...new Map(free.map(p=>[p.provider_id,p])).values()
  ];

  return `
  <section class="stage">
    <h2>مشاهدة ${esc(name)}</h2>

    ${unique.length?`
      <div class="screen">
        <strong>منصات المشاهدة المجانية</strong>
        <p>${unique.map(p=>esc(p.provider_name)).join("، ")}</p>
        <p>تحققي من توفر المشاهدة المجانية في بلدك.</p>
      </div>
    `:`
      <div class="screen">
        <strong>لا توجد منصة مجانية مسجلة حالياً.</strong>
        <p>تحققي من خيارات المشاهدة الرسمية.</p>
        <a class="btn"
          href="https://www.themoviedb.org/${type}/${id}/watch"
          target="_blank" rel="noopener">
          خيارات المشاهدة ▶
        </a>
      </div>
    `}
  </section>`;
}


function providers(code){
  const o=offers[code]||{};

  const kinds={
    flatrate:"بالاشتراك",
    free:"مجاناً",
    ads:"مجاناً مع إعلانات",
    rent:"للإيجار",
    buy:"للشراء"
  };

  const rows=Object.entries(kinds)
    .filter(([k])=>o[k])
    .map(([k,l])=>
      `<p>${l}: ${o[k].map(p=>esc(p.provider_name)).join("، ")}</p>`
    ).join("");

  return rows
    +(o.link?`<p><a class="btn" href="${esc(o.link)}" target="_blank" rel="noopener">خيارات المشاهدة</a></p>`:"")
    ||`<p class="note">لا توجد منصات مسجّلة لهذه الدولة.</p>`;
}


function where(d){
  offers=d["watch/providers"]?.results||{};

  const codes=Object.keys(offers);

  if(!codes.length){
    return note("أين تشاهده رسمياً","لا توجد معلومات عن منصات تعرضه.");
  }

  const mine=codes.includes("JO")?"JO":codes[0];

  return `
  <section>
    <h2>أين تشاهده رسمياً</h2>
    <select id="region" aria-label="الدولة">
      ${codes.map(c=>opt(c,country(c),mine)).join("")}
    </select>
    <div id="providers">${providers(mine)}</div>
    <p class="note">بيانات المنصات من JustWatch.</p>
  </section>`;
}


async function title(type,id){
  const d=await api(`/${type}/${+id}`);
  const t=item(d,type);
  const k=trailer(d);

  const saved=favs().some(f=>f.id===t.id&&f.type===type);

  const people=list=>list.map(c=>item(c,"person"));

  const makers=type==="movie"
    ?d.credits?.crew.filter(c=>c.job==="Director")
    :d.created_by;

  const length=type==="movie"
    ?d.runtime&&`${d.runtime} دقيقة`
    :d.number_of_seasons&&`المواسم: ${d.number_of_seasons}`;

  app.onclick=e=>{
    if(e.target.id!=="fav") return;

    const rest=favs().filter(f=>!(f.id===t.id&&f.type===type));

    try{
      localStorage.setItem(
        "favs",
        JSON.stringify(saved?rest:[...rest,{id:t.id,type}])
      );
    }catch{}

    render();
  };

  const bg=d.backdrop_path
    ?` style="background:linear-gradient(0deg,var(--bg),transparent),url('${img(d.backdrop_path,"w1280")}') center/cover"`
    :"";

  return `
  <div class="hero"${bg}>
    <h1>${esc(t.name)}</h1>
    <p>${esc(t.year)}، التقييم ${t.rating}${length?"، "+length:""}</p>
    <p>
      ${esc((d.genres||[]).map(x=>x.name).join("، "))}
      <br>
      ${esc((d.origin_country||[]).map(c=>country(c)).join("، "))}
    </p>
    <button class="btn" id="fav">
      ${saved?"إزالة من المفضلة":"أضف إلى المفضلة"}
    </button>
  </div>`
  +await stage(type,t.id,t.name)
  +where(d)
  +note("القصة",esc(d.overview||"لا يوجد وصف."))
  +section(type==="movie"?"الإخراج":"صنّاع العمل",people(makers||[]))
  +section("التمثيل",people(d.credits?.cast?.slice(0,12)||[]))
  +(k?`<section><h2>الإعلان الرسمي</h2>${player(k)}</section>`:"");
}


async function person(id){
  const d=await api(`/person/${+id}`);
  const c=d.combined_credits;

  const works=list=>[
    ...new Map(list.map(x=>[x.media_type+x.id,item(x)])).values()
  ].sort((a,b)=>b.popularity-a.popularity).slice(0,40);

  return note(esc(d.name),esc(d.biography||""))
    +section("أخرج",works(c.crew.filter(x=>x.job==="Director")),"grid")
    +section("مثّل في",works(c.cast),"grid");
}


async function trailers(){
  const some=items(await api("/movie/popular"),"movie").slice(0,6);

  const all=await Promise.all(some.map(async t=>{
    const k=trailer(await api(`/movie/${t.id}`));
    return k?`<h2>${esc(t.name)}</h2>${player(k)}`:"";
  }));

  return `<section>${all.join("")||"لا توجد إعلانات رسمية حالياً."}</section>`;
}


let run=0;
let live=false;
let timer;
let typed=0;


async function render(){
  const mine=++run;

  const [path,query]=location.hash.slice(2).split("?");
  const [page,a,b]=path.split("/");

  app.onclick=null;
  suggest.innerHTML="";

  let html;

  if(!live){
    html=note(
      "الموقع غير مربوط بـ TMDB",
      "أضف TMDB_API_KEY إلى ملف .env ثم شغّل: node --env-file=.env server.js"
    );
  }else{
    app.innerHTML=note("جارٍ التحميل","");

    try{
      html=await(
        page==="browse"
          ?browse(a==="tv"?"tv":"movie",new URLSearchParams(query))
          :page==="title"
            ?title(a==="tv"?"tv":"movie",b)
            :page==="person"
              ?person(a)
              :page==="trailers"
                ?trailers()
                :home()
      );
    }catch(e){
      console.error("Page loading error:",e);
      html=note(
        "تعذّر تحميل البيانات",
        "تحقق من الاتصال ومن المفتاح ثم أعد تحميل الصفحة."
      );
    }
  }

  if(mine!==run) return;

  app.innerHTML=html;

  document.querySelectorAll("nav a").forEach(n=>
    n.getAttribute("href")==="#/"+path
      ?n.setAttribute("aria-current","page")
      :n.removeAttribute("aria-current")
  );
}


function apply(){
  const box=document.getElementById("filters");
  const p=new URLSearchParams(location.hash.split("?")[1]);

  const type=box.querySelector("[name=type]").value;
  const changed=!location.hash.startsWith(`#/browse/${type}`);

  for(const k of ["g","y","r","l"]){
    const v=box.querySelector(`[name=${k}]`).value;

    v&&!(changed&&k==="g")
      ?p.set(k,v)
      :p.delete(k);
  }

  const c=[...box.querySelectorAll("[name=c]:checked")].map(x=>x.value);

  c.length?p.set("c",c.join(",")):p.delete("c");

  p.delete("p");

  location.hash=`#/browse/${type}?${p}`;
}


app.addEventListener("change",e=>{
  if(e.target.matches("#filters select,#filters [name=y]")){
    apply();
  }
});


app.addEventListener("change",e=>{
  if(e.target.id==="region"){
    document.getElementById("providers").innerHTML=providers(e.target.value);
  }
});


app.addEventListener("error",e=>{
  if(e.target.tagName==="VIDEO"){
    const error=document.getElementById("verror");
    if(error) error.hidden=false;
  }
},true);


app.addEventListener("click",e=>{
  if(e.target.id==="apply") apply();
});


app.addEventListener("input",e=>{
  if(e.target.id==="find"){
    document.querySelectorAll("#countries label").forEach(l=>{
      l.hidden=!l.textContent.includes(e.target.value.trim());
    });
  }
});


search.addEventListener("input",()=>{
  clearTimeout(timer);

  const mine=++typed;
  const q=search.value.trim();

  if(q.length<2||!live){
    suggest.innerHTML="";
    return;
  }

  timer=setTimeout(async()=>{
    try{
      const d=await api("/search/multi",{query:q});

      if(mine!==typed) return;

      const kind={
        movie:"فيلم",
        tv:"مسلسل",
        person:"شخص"
      };

      suggest.innerHTML=d.results.slice(0,6)
        .map(x=>item(x))
        .map(t=>`<a href="${href(t)}">${esc(t.name)} (${kind[t.type]})</a>`)
        .join("");

    }catch(e){
      console.error(e);
      suggest.innerHTML="";
    }
  },300);
});


document.getElementById("form").addEventListener("submit",e=>{
  e.preventDefault();

  clearTimeout(timer);
  typed++;
  suggest.innerHTML="";

  const q=search.value.trim();

  const type=location.hash.startsWith("#/browse/tv")
    ?"tv"
    :"movie";

  if(q){
    location.hash=`#/browse/${type}?${new URLSearchParams({q})}`;
  }
});


addEventListener("hashchange",()=>{
  typed++;
  clearTimeout(timer);
  scrollTo(0,0);
  render();
});


fetch("/api/status")
  .then(r=>{
    if(!r.ok) throw new Error(r.status);
    return r.json();
  })
  .then(s=>live=s.live)
  .catch(e=>{
    console.error("TMDB status error:",e);
    live=false;
  })
  .finally(render);
