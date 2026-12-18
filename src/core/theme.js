// The ChaiUI look (ui.chaicode.com) as plain CSS. Dark by default; orange is never a fill.
export const FONTS = '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400..700&family=Montserrat:wght@500..700&family=Onest:wght@600&display=swap">';

export const CSS = `
:root{color-scheme:dark;--bg:oklch(.145 0 0);--fg:oklch(.985 0 0);--muted:oklch(.708 0 0);--line:oklch(1 0 0/10%);
--primary:oklch(.922 0 0);--on-primary:oklch(.205 0 0);--brand:oklch(75% .183 55.934);--highlight:oklch(.954 .038 75.164);
--edge:rgb(255 247 237/.15);--edge-hover:rgb(255 247 237/.3);--fill:rgb(0 0 0/.1);--glow:rgb(255 237 213/.09);
--green:#4ade80;--yellow:#facc15;--red:#f87171}
:root[data-theme=light]{color-scheme:light;--bg:oklch(1 0 0);--fg:oklch(.145 0 0);--muted:oklch(.45 0 0);--line:oklch(.922 0 0);
--primary:oklch(.205 0 0);--on-primary:oklch(.985 0 0);--brand:oklch(66.6% .179 58.318);--highlight:oklch(.476 .114 61.907);
--edge:rgb(120 53 15/.15);--edge-hover:rgb(120 53 15/.25);--fill:rgb(255 255 255/.7);--glow:rgb(180 83 9/.08);
--green:#15803d;--yellow:#a16207;--red:#b91c1c}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(70% 420px at 50% 0,var(--glow),transparent) no-repeat var(--bg);color:var(--fg);
font:15px/1.6 Manrope,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased;min-height:100vh}
header,main{max-width:72rem;margin:0 auto;padding:16px 24px}main{padding-bottom:72px}
header{display:flex;justify-content:space-between;align-items:center}
.logo{font:600 18px Onest,Manrope,sans-serif}.logo i{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--brand);margin-left:3px}
.theme{background:none;border:1px solid var(--line);color:var(--fg);border-radius:8px 0 8px 0;padding:4px 12px;font:500 13px Manrope,sans-serif;cursor:pointer}
h1{font-size:clamp(24px,4vw,30px);font-weight:500;text-align:center;margin:24px 0 8px}
.sub{color:var(--muted);text-align:center;margin:0 auto 32px;max-width:48rem}
.highlight{font-family:Montserrat,sans-serif;font-weight:500;letter-spacing:-.025em;color:var(--highlight)}
section{border:1px solid var(--edge);border-radius:14px;background:var(--fill);backdrop-filter:blur(4px);padding:20px;margin:0 0 16px;transition:border-color .3s}
section:hover{border-color:var(--edge-hover)}
h2{font:600 18px/1.4 Montserrat,sans-serif;margin:0 0 6px}h2 small{font:400 13px Manrope,sans-serif;color:var(--muted);margin-left:6px}
.job{border-top:1px solid var(--line);padding:14px 0}.job:first-of-type{border-top:0;padding-top:6px}
.t{font:600 15px Montserrat,sans-serif}.meta{color:var(--muted);font-size:13px}
.tag{display:inline-block;border:1px solid var(--line);border-radius:6px;padding:0 7px;margin-left:8px;font:500 12px Manrope,sans-serif;color:var(--green)}
.tag.y,.gap b{color:var(--yellow)}.have b{color:var(--green)}
.url{font-size:13px;margin:4px 0;overflow-wrap:anywhere;color:var(--muted)}
.url a{color:var(--fg);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line)}
a{transition:color .2s,background-color .2s}a:hover{color:var(--brand)}.url a:hover{color:var(--brand)}
button.b{background:none;cursor:pointer;font-family:Manrope,sans-serif}
a.b,button.b{display:inline-flex;align-items:center;height:32px;margin:8px 8px 0 0;padding:0 12px;border:1px solid var(--line);border-radius:8px 0 8px 0;text-decoration:none;color:var(--fg);font-size:13px;font-weight:500}
a.b.apply{border-color:var(--primary);background:var(--primary);color:var(--on-primary);border-radius:0 8px 0 8px;font:600 13px Montserrat,sans-serif}
a.b.apply:hover{opacity:.9}
.people{margin-top:14px;padding-top:10px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}
.none{color:var(--muted);font-size:14px}.err{color:var(--red);font-size:13px}
details{margin-top:10px}summary{cursor:pointer;color:var(--muted)}.jd{white-space:pre-wrap;color:var(--muted);font-size:14px}
`;

// Remembers the choice; storage can be blocked for local files, so it is optional.
export const HEAD_SCRIPT = "<script>try{document.documentElement.dataset.theme=localStorage.getItem('theme')||'dark'}catch(e){}</script>";
export const HEADER = `<header><span class="logo">Job Alert<i></i></span><button class="theme" type="button" onclick="var r=document.documentElement,t=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=t;try{localStorage.setItem('theme',t)}catch(e){}">&#9680; Theme</button></header>`;
