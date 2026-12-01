const express = require("express");
const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json());
app.use(express.static("public"));

const platforms = {
  instagram: {name:"Instagram", url:u=>`https://www.instagram.com/${u}/`, check:"profile"},
  tiktok: {name:"TikTok", url:u=>`https://www.tiktok.com/@${u}`, check:"profile"},
  snapchat: {name:"Snapchat", url:u=>`https://www.snapchat.com/add/${u}`, check:"profile"},
  x: {name:"X", url:u=>`https://x.com/${u}`, check:"profile"},
  roblox: {name:"Roblox", url:u=>`https://www.roblox.com/users/profile?username=${u}`, check:"roblox"},
  discord: {name:"Discord", url:u=>`https://discord.com/users/${u}`, check:"unsupported"},
  telegram: {name:"Telegram", url:u=>`https://t.me/${u}`, check:"telegram"},
  twitch: {name:"Twitch", url:u=>`https://www.twitch.tv/${u}`, check:"profile"},
  youtube: {name:"YouTube", url:u=>`https://www.youtube.com/@${u}`, check:"profile"}
};

async function checkOne(key, username) {
  const p = platforms[key];
  if (!p) return null;
  const profileUrl = p.url(username);
  if (p.check === "unsupported") {
    return {platform:p.name, status:"unknown", message:"لا توجد وسيلة عامة موثوقة للتحقق من توفر الاسم.", url:profileUrl};
  }
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), 7000);
  try {
    if (p.check === "roblox") {
      const r = await fetch("https://users.roblox.com/v1/usernames/users", {
        method:"POST", headers:{"content-type":"application/json"},
        body:JSON.stringify({usernames:[username], excludeBannedUsers:false}),
        signal:controller.signal
      });
      if (!r.ok) throw new Error("Roblox API blocked");
      const data = await r.json();
      const found = Array.isArray(data.data) && data.data.some(x=>x.name.toLowerCase()===username.toLowerCase());
      return {platform:p.name,status:found?"taken":"available",message:found?"اسم المستخدم مستخدم.":"لم يظهر الاسم في بحث Roblox.",url:profileUrl};
    }
    const r = await fetch(profileUrl, {
      method:"GET",
      redirect:"follow",
      headers:{"user-agent":"Mozilla/5.0 (compatible; UserHunter/1.0)","accept":"text/html"}
      ,signal:controller.signal
    });
    // Most social platforms intentionally obscure profile existence or block automated requests.
    if (r.status === 404) return {platform:p.name,status:"available",message:"أعاد الموقع 404؛ قد يكون الاسم غير موجود، لكن يلزم تأكيد يدوي.",url:profileUrl, confidence:"low"};
    if (r.status === 200) return {platform:p.name,status:"taken",message:"صفحة الملف الشخصي استجابت؛ الاسم غالباً مستخدم.",url:profileUrl, confidence:"medium"};
    return {platform:p.name,status:"unknown",message:`استجابة المنصة ${r.status}; لا يمكن الجزم بالتوفر.`,url:profileUrl};
  } catch(e) {
    return {platform:p.name,status:"unknown",message:"المنصة حجبت الفحص أو تعذّر الاتصال. افتح الرابط للتأكد يدوياً.",url:profileUrl};
  } finally { clearTimeout(timer); }
}

app.get("/api/platforms",(req,res)=>res.json(Object.entries(platforms).map(([id,p])=>({id,name:p.name}))));
app.post("/api/check", async (req,res)=>{
  const username = String(req.body.username || "").trim().replace(/^@/,"");
  const selected = Array.isArray(req.body.platforms) ? req.body.platforms : Object.keys(platforms);
  if (!/^[a-zA-Z0-9._]{2,30}$/.test(username)) return res.status(400).json({error:"اكتب يوزر من 2 إلى 30 حرفاً، باستخدام الحروف والأرقام والنقطة والشرطة السفلية."});
  const keys = selected.filter(k=>platforms[k]);
  const results = await Promise.all(keys.map(k=>checkOne(k,username)));
  res.json({username,results});
});
app.listen(PORT,()=>console.log(`UserHunter running on http://localhost:${PORT}`));
