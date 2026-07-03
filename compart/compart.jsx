import React, { useState, useEffect, useMemo, useCallback } from "react";

/* ------------------------------------------------------------------ */
/*  Compart — plataforma de artistas e comissões                       */
/*  Armazenamento: window.storage, tudo LOCAL a este navegador/sessão   */
/*  (nada é compartilhado entre pessoas diferentes usando o site)       */
/* ------------------------------------------------------------------ */

const STYLES = [
  { id: "anime", label: "Anime" },
  { id: "realista", label: "Realista" },
  { id: "cartoon", label: "Cartoon" },
  { id: "pixel", label: "Pixel Art" },
  { id: "fanart", label: "Fan Art" },
  { id: "outro", label: "Outro" },
];

const PLACEHOLDER_SEEDS = [
  { seed: "compart-a1", hue: "270" },
  { seed: "compart-a2", hue: "20" },
  { seed: "compart-a3", hue: "200" },
  { seed: "compart-a4", hue: "320" },
  { seed: "compart-a5", hue: "150" },
];

function gradientCover(seedStr) {
  // Deterministic soft gradient placeholder, no network needed.
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  const h1 = h % 360;
  const h2 = (h1 + 55) % 360;
  return `linear-gradient(150deg, hsl(${h1} 70% 88%), hsl(${h2} 75% 80%))`;
}

async function hashPassword(pw) {
  try {
    const enc = new TextEncoder().encode("compart::" + pw);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    // fallback, non-cryptographic but keeps demo working offline
    let h = 0;
    for (let i = 0; i < pw.length; i++) h = (h * 33 + pw.charCodeAt(i)) >>> 0;
    return "fb" + h.toString(16);
  }
}

function slug(username) {
  return (username || "").trim().toLowerCase();
}

async function loadDirectory() {
  try {
    const res = await window.storage.get("compart:directory", false);
    return res && res.value ? JSON.parse(res.value) : {};
  } catch (e) {
    return {};
  }
}

async function saveDirectory(dir) {
  try {
    await window.storage.set("compart:directory", JSON.stringify(dir), false);
    return true;
  } catch (e) {
    return false;
  }
}

async function loadSession() {
  try {
    const res = await window.storage.get("compart:session", false);
    return res && res.value ? JSON.parse(res.value) : null;
  } catch (e) {
    return null;
  }
}

async function saveSession(username) {
  try {
    await window.storage.set("compart:session", JSON.stringify({ username }), false);
  } catch (e) {}
}

async function clearSession() {
  try {
    await window.storage.delete("compart:session", false);
  } catch (e) {}
}

async function loadTheme() {
  try {
    const res = await window.storage.get("compart:theme", false);
    return res && res.value ? res.value : null;
  } catch (e) {
    return null;
  }
}

async function saveTheme(theme) {
  try {
    await window.storage.set("compart:theme", theme, false);
  } catch (e) {}
}

function avgRating(profile) {
  const reviews = (profile && profile.reviews) || [];
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return sum / reviews.length;
}

function seedProfile(username, style, bio, coverSeed, statusOpen, links, reviews) {
  return {
    username,
    displayName: username,
    email: "",
    passwordHash: "seed",
    bio,
    avatar: "",
    style,
    status: statusOpen ? "aberta" : "fechada",
    links,
    gallery: [1, 2, 3].map((n) => ({ id: coverSeed + "-" + n, url: "", label: "" })),
    coverSeed,
    reviews: reviews || [],
    createdAt: Date.now(),
    seeded: true,
  };
}

function seedDirectory() {
  const d = {};
  const mkReview = (name, rating, comment, daysAgo) => ({
    id: "seed-rev-" + name + daysAgo, reviewer: "seed:" + name, reviewerName: name, rating, comment,
    createdAt: Date.now() - daysAgo * 86400000,
  });
  const entries = [
    ["luna.ferrari", "anime", "Ilustradora de personagens fofos e coloridos. Apaixonada por cores vivas.", "seed-luna", true, { instagram: "https://instagram.com", discord: "", other: "" },
      [mkReview("Bia", 5, "Super atenciosa e entregou antes do prazo!", 6), mkReview("Rafa", 4, "Ficou lindo, só demorou um pouco a resposta no início.", 20)]],
    ["kaio.draws", "realista", "Retratos realistas a grafite e digital. Encomendas com carinho e prazo combinado.", "seed-kaio", false, { instagram: "", discord: "kaio#0001", other: "" },
      [mkReview("Marina", 5, "Retrato ficou impressionante, recomendo muito.", 12)]],
    ["nina.doodle", "cartoon", "Personagens cartoon expressivos para avatares e mascotes.", "seed-nina", true, { instagram: "https://instagram.com", discord: "", other: "https://twitter.com" }, []],
    ["pxl.rio", "pixel", "Sprites e cenas em pixel art para jogos indie e perfis.", "seed-pxl", true, { instagram: "", discord: "pxlrio#7777", other: "" },
      [mkReview("Dudu", 5, "Sprites perfeitos pro meu jogo, comunicação excelente.", 3)]],
    ["capa.fan", "fanart", "Fan arts de séries e jogos, com um toque autoral.", "seed-capa", false, { instagram: "https://instagram.com", discord: "", other: "" }, []],
  ];
  entries.forEach(([u, style, bio, seed, open, links, reviews]) => {
    d[slug(u)] = seedProfile(u, style, bio, seed, open, links, reviews);
  });
  return d;
}

/* ------------------------------- UI bits ------------------------------- */

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap');

      .compart-root {
        --ink: #241733;
        --canvas: #FBF8FD;
        --surface: #FFFFFF;
        --surface-2: #F4EEFB;
        --brush: #7C5CFC;
        --brush-dark: #5F3FE0;
        --coral: #FF8A5B;
        --slate: #635A73;
        --line: #E4DAF5;
        --overlay: rgba(251,248,253,0.88);
        --shadow-color: rgba(36,23,51,0.16);
        --placeholder-text: rgba(36,23,51,0.35);
        --status-open-bg: rgba(47,168,106,0.12);
        --status-open-text: #1F7A4C;
        --status-closed-bg: rgba(99,90,115,0.1);
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        background: var(--canvas);
        color: var(--ink);
        min-height: 100vh;
        transition: background .25s ease, color .25s ease;
      }
      .compart-root.dark {
        --ink: #F1EBFB;
        --canvas: #17111F;
        --surface: #221A2E;
        --surface-2: #2B2138;
        --brush: #9B82FF;
        --brush-dark: #B7A4FF;
        --coral: #FFA075;
        --slate: #B6A9CC;
        --line: #3A2E4D;
        --overlay: rgba(23,17,31,0.85);
        --shadow-color: rgba(0,0,0,0.5);
        --placeholder-text: rgba(241,235,251,0.35);
        --status-open-bg: rgba(61,220,132,0.16);
        --status-open-text: #6FE3A3;
        --status-closed-bg: rgba(182,169,204,0.14);
      }
      .compart-root * { transition: background-color .25s ease, border-color .25s ease, color .25s ease; }
      .compart-root .font-display { font-family: 'Fraunces', serif; }
      .compart-root .font-mono { font-family: 'IBM Plex Mono', monospace; }

      .compart-scrollbar::-webkit-scrollbar { height: 6px; width: 6px; }
      .compart-scrollbar::-webkit-scrollbar-thumb { background: var(--line); border-radius: 4px; }

      .brush-pill {
        border-radius: 999px 999px 999px 4px;
      }

      .status-dot { position: relative; display:inline-block; width: 8px; height: 8px; border-radius: 50%; }
      .status-dot.open { background: var(--status-open-text); }
      .status-dot.open::after {
        content: ''; position: absolute; inset: -4px; border-radius: 50%;
        background: var(--status-open-text); opacity: .35; animation: compart-pulse 1.8s ease-out infinite;
      }
      .status-dot.closed { background: var(--slate); opacity: .55; }
      @keyframes compart-pulse {
        0% { transform: scale(0.6); opacity: .45; }
        70% { transform: scale(2.1); opacity: 0; }
        100% { opacity: 0; }
      }

      .art-card { transition: transform .35s cubic-bezier(.2,.8,.2,1), box-shadow .35s ease; }
      .art-card:hover { transform: translateY(-6px) rotate(-0.4deg); box-shadow: 0 24px 40px -20px rgba(124,92,252,0.35); }

      .chip {
        font-family: 'IBM Plex Mono', monospace;
        font-size: 12px;
        letter-spacing: .02em;
      }

      .compart-input {
        border: 1.5px solid var(--line);
        background: var(--surface);
        color: var(--ink);
        border-radius: 12px;
        padding: 10px 14px;
        font-size: 14px;
        width: 100%;
        outline: none;
        transition: border-color .2s ease, box-shadow .2s ease;
      }
      .compart-input:focus {
        border-color: var(--brush);
        box-shadow: 0 0 0 3px rgba(124,92,252,0.15);
      }
      .compart-btn-primary {
        background: linear-gradient(135deg, var(--brush), var(--brush-dark));
        color: white;
        border-radius: 999px;
        padding: 10px 22px;
        font-weight: 600;
        font-size: 14px;
        transition: transform .15s ease, box-shadow .15s ease;
        box-shadow: 0 10px 20px -10px rgba(124,92,252,.6);
      }
      .compart-btn-primary:hover { transform: translateY(-1px); }
      .compart-btn-primary:disabled { opacity: .5; cursor: not-allowed; transform: none; }

      .compart-btn-ghost {
        background: transparent;
        border: 1.5px solid var(--line);
        color: var(--ink);
        border-radius: 999px;
        padding: 9px 20px;
        font-weight: 600;
        font-size: 14px;
        transition: border-color .2s ease, background .2s ease;
      }
      .compart-btn-ghost:hover { border-color: var(--brush); background: var(--surface); }

      .blob {
        position: absolute; border-radius: 50%;
        filter: blur(60px); opacity: .5; pointer-events: none;
      }

      @media (prefers-reduced-motion: reduce) {
        .art-card, .status-dot.open::after { animation: none !important; transition: none !important; }
      }
    `}</style>
  );
}

function Avatar({ name, url, size = 40 }) {
  const initials = (name || "?").trim().slice(0, 2).toUpperCase();
  const style = {
    width: size,
    height: size,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 700,
    fontSize: size * 0.36,
    color: "#fff",
    flexShrink: 0,
    overflow: "hidden",
    border: "2px solid var(--canvas)",
    boxShadow: "0 2px 8px var(--shadow-color)",
  };
  if (url) {
    return (
      <div style={style}>
        <img src={url} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }}
          onError={(e) => { e.target.style.display = "none"; }} />
      </div>
    );
  }
  return <div style={{ ...style, background: gradientCover(name || "x").replace("linear-gradient(150deg,", "linear-gradient(135deg,").replace(/hsl\((\d+) 70% 88%\)/, "hsl($1 65% 62%)").replace(/hsl\((\d+) 75% 80%\)/, "hsl($1 60% 45%)") }}>{initials}</div>;
}

function StarIcon({ filled, size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "var(--coral)" : "none"} stroke="var(--coral)" strokeWidth="1.5" strokeLinejoin="round">
      <polygon points="12 2.5 15.1 8.9 22.1 9.9 17 14.8 18.2 21.8 12 18.5 5.8 21.8 7 14.8 1.9 9.9 8.9 8.9" />
    </svg>
  );
}

function Stars({ value, size = 15 }) {
  const rounded = Math.round(value);
  return (
    <span style={{ display: "inline-flex", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => <StarIcon key={i} filled={i <= rounded} size={size} />)}
    </span>
  );
}

function StarInput({ value, onChange, size = 24 }) {
  return (
    <span style={{ display: "inline-flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" onClick={() => onChange(i)} aria-label={`${i} estrela${i > 1 ? "s" : ""}`}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
          <StarIcon filled={i <= value} size={size} />
        </button>
      ))}
    </span>
  );
}

function RatingSummary({ profile, size = 14 }) {
  const avg = avgRating(profile);
  const count = (profile.reviews || []).length;
  if (avg === null) {
    return <span className="chip" style={{ color: "var(--slate)" }}>Sem avaliações ainda</span>;
  }
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <Stars value={avg} size={size} />
      <span className="chip" style={{ color: "var(--slate)", fontWeight: 600 }}>{avg.toFixed(1)} · {count} avalia{count === 1 ? "ção" : "ções"}</span>
    </span>
  );
}

function StatusPill({ status }) {
  const isOpen = status === "aberta";
  return (
    <span className="brush-pill chip" style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "4px 12px 4px 8px",
      background: isOpen ? "var(--status-open-bg)" : "var(--status-closed-bg)",
      color: isOpen ? "var(--status-open-text)" : "var(--slate)",
      fontWeight: 600,
    }}>
      <span className={`status-dot ${isOpen ? "open" : "closed"}`} />
      {isOpen ? "COMISSÕES ABERTAS" : "COMISSÕES FECHADAS"}
    </span>
  );
}

function StyleTag({ styleId }) {
  const s = STYLES.find((s) => s.id === styleId);
  return (
    <span className="chip" style={{
      color: "var(--brush-dark)", background: "rgba(124,92,252,0.12)",
      padding: "3px 10px", borderRadius: 999, fontWeight: 600,
    }}>{(s ? s.label : styleId || "Outro").toUpperCase()}</span>
  );
}

/* ------------------------------- Nav ------------------------------- */

function ThemeToggle({ dark, onToggle }) {
  return (
    <button
      onClick={onToggle}
      aria-label={dark ? "Ativar modo claro" : "Ativar modo escuro"}
      title={dark ? "Modo claro" : "Modo escuro"}
      style={{
        width: 36, height: 36, borderRadius: "50%", border: "1.5px solid var(--line)",
        background: "var(--surface)", display: "flex", alignItems: "center", justifyContent: "center",
        cursor: "pointer", flexShrink: 0,
      }}
    >
      {dark ? (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8L6 18M18 6l1.8-1.8" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--brush-dark)" stroke="none">
          <path d="M20.6 15.5A9 9 0 1 1 8.5 3.4a7 7 0 1 0 12.1 12.1z" />
        </svg>
      )}
    </button>
  );
}

function Nav({ view, currentUser, onNavigate, onLogout, dark, onToggleTheme }) {
  return (
    <div style={{ position: "sticky", top: 0, zIndex: 30, background: "var(--overlay)", backdropFilter: "blur(10px)", borderBottom: "1px solid var(--line)" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer" }}>
          <span style={{
            width: 34, height: 34, borderRadius: "10px 10px 10px 3px",
            background: "linear-gradient(135deg, var(--brush), var(--coral))",
            display: "inline-block",
          }} />
          <span className="font-display" style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)" }}>Compart</span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ThemeToggle dark={dark} onToggle={onToggleTheme} />
          {currentUser ? (
            <>
              <button onClick={() => onNavigate("profile", currentUser.username)} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer" }}>
                <Avatar name={currentUser.displayName || currentUser.username} url={currentUser.avatar} size={30} />
                <span style={{ fontSize: 14, fontWeight: 600, display: window.innerWidth < 640 ? "none" : "inline" }}>@{currentUser.username}</span>
              </button>
              <button className="compart-btn-ghost" onClick={onLogout}>Sair</button>
            </>
          ) : (
            <>
              <button className="compart-btn-ghost" onClick={() => onNavigate("login")}>Entrar</button>
              <button className="compart-btn-primary" onClick={() => onNavigate("register")}>Criar conta</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- Home ------------------------------- */

function ArtistCard({ profile, onClick }) {
  const cover = profile.gallery && profile.gallery[0] && profile.gallery[0].url;
  return (
    <button onClick={onClick} className="art-card" style={{
      textAlign: "left", background: "var(--surface)", borderRadius: 18, overflow: "hidden",
      border: "1px solid var(--line)", cursor: "pointer", display: "flex", flexDirection: "column",
    }}>
      <div style={{ aspectRatio: "4/5", background: cover ? `url(${cover}) center/cover` : gradientCover(profile.coverSeed || profile.username), position: "relative" }}>
        {!cover && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Fraunces, serif", fontSize: 15, color: "var(--placeholder-text)", padding: 16, textAlign: "center" }}>
            sem imagens ainda
          </div>
        )}
        <div style={{ position: "absolute", top: 10, left: 10 }}>
          <StyleTag styleId={profile.style} />
        </div>
      </div>
      <div style={{ padding: "12px 14px 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Avatar name={profile.displayName || profile.username} url={profile.avatar} size={26} />
          <span style={{ fontWeight: 700, fontSize: 14.5 }}>{profile.displayName || profile.username}</span>
        </div>
        <div className="font-mono" style={{ fontSize: 12, color: "var(--slate)", marginTop: 2 }}>@{profile.username}</div>
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          <StatusPill status={profile.status} />
          <RatingSummary profile={profile} size={12} />
        </div>
      </div>
    </button>
  );
}

function Home({ directory, onOpenProfile }) {
  const [filter, setFilter] = useState("todos");
  const [query, setQuery] = useState("");

  const artists = useMemo(() => Object.values(directory).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), [directory]);

  const filtered = useMemo(() => {
    return artists.filter((a) => {
      const matchStyle = filter === "todos" || a.style === filter;
      const q = query.trim().toLowerCase();
      const matchQuery = !q || a.username.toLowerCase().includes(q) || (a.bio || "").toLowerCase().includes(q) || (a.displayName || "").toLowerCase().includes(q);
      return matchStyle && matchQuery;
    });
  }, [artists, filter, query]);

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 20px 70px" }}>
      <div style={{ position: "relative", marginBottom: 30, padding: "34px 8px 8px" }}>
        <div className="blob" style={{ width: 260, height: 260, background: "var(--brush)", top: -80, left: -60 }} />
        <div className="blob" style={{ width: 220, height: 220, background: "var(--coral)", top: -60, right: -40, opacity: .3 }} />
        <h1 className="font-display" style={{ fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 600, lineHeight: 1.08, position: "relative" }}>
          Encontre o próximo <span style={{ color: "var(--brush)" }}>traço</span> para a sua ideia.
        </h1>
        <p style={{ color: "var(--slate)", marginTop: 10, maxWidth: 560, position: "relative", fontSize: 15.5 }}>
          Galerias de artistas independentes, prontos para transformar sua ideia em arte — encontre alguém com o estilo certo e o status de comissão aberto.
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
        <div className="compart-scrollbar" style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
          {[{ id: "todos", label: "Todos" }, ...STYLES].map((s) => (
            <button key={s.id} onClick={() => setFilter(s.id)} className="chip" style={{
              whiteSpace: "nowrap", padding: "8px 16px", borderRadius: 999,
              border: "1.5px solid " + (filter === s.id ? "var(--brush)" : "var(--line)"),
              background: filter === s.id ? "var(--brush)" : "var(--surface)",
              color: filter === s.id ? "#fff" : "var(--ink)",
              fontWeight: 600, cursor: "pointer",
            }}>{s.label}</button>
          ))}
        </div>
        <input
          className="compart-input"
          style={{ maxWidth: 260 }}
          placeholder="Buscar artista ou palavra-chave"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "70px 20px", color: "var(--slate)", border: "1.5px dashed var(--line)", borderRadius: 20, background: "var(--surface)" }}>
          <div className="font-display" style={{ fontSize: 20, color: "var(--ink)", marginBottom: 6 }}>Nenhum artista por aqui ainda</div>
          <div style={{ fontSize: 14 }}>Tente outro filtro, outra busca — ou seja o primeiro a criar um perfil.</div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 18 }}>
          {filtered.map((a) => (
            <ArtistCard key={a.username} profile={a} onClick={() => onOpenProfile(a.username)} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Auth pages ------------------------------- */

function AuthShell({ title, subtitle, children }) {
  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: "60px 20px 80px", position: "relative" }}>
      <div className="blob" style={{ width: 220, height: 220, background: "var(--brush)", top: -20, left: -80 }} />
      <div style={{ position: "relative", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 22, padding: "34px 28px", boxShadow: "0 30px 60px -30px var(--shadow-color)" }}>
        <h1 className="font-display" style={{ fontSize: 26, fontWeight: 600, marginBottom: 4 }}>{title}</h1>
        <p style={{ color: "var(--slate)", fontSize: 14, marginBottom: 22 }}>{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--slate)", marginBottom: 6, textTransform: "uppercase", letterSpacing: ".03em" }}>{label}</label>
      {children}
    </div>
  );
}

function LoginPage({ directory, onLogin, onNavigate }) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!id.trim() || !password) { setError("Preencha usuário/e-mail e senha."); return; }
    setLoading(true);
    const lookup = slug(id);
    let profile = directory[lookup];
    if (!profile) {
      profile = Object.values(directory).find((p) => p.email && p.email.toLowerCase() === lookup);
    }
    if (!profile) { setError("Não encontramos essa conta."); setLoading(false); return; }
    if (profile.seeded) { setError("Esta é uma conta de demonstração e não pode ser acessada por login. Crie sua própria conta!"); setLoading(false); return; }
    const hash = await hashPassword(password);
    if (hash !== profile.passwordHash) { setError("Senha incorreta."); setLoading(false); return; }
    setLoading(false);
    onLogin(profile.username);
  };

  return (
    <AuthShell title="Bem-vindo de volta" subtitle="Entre com seu usuário ou e-mail para continuar.">
      <form onSubmit={handleSubmit}>
        <Field label="Usuário ou e-mail">
          <input className="compart-input" value={id} onChange={(e) => setId(e.target.value)} placeholder="ex: luna.ferrari" autoFocus />
        </Field>
        <Field label="Senha">
          <input className="compart-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </Field>
        {error && <p style={{ color: "#C4453B", fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <button className="compart-btn-primary" style={{ width: "100%" }} disabled={loading}>{loading ? "Entrando…" : "Entrar"}</button>
      </form>
      <p style={{ fontSize: 13.5, color: "var(--slate)", marginTop: 18, textAlign: "center" }}>
        Ainda não tem conta?{" "}
        <button onClick={() => onNavigate("register")} style={{ background: "none", border: "none", color: "var(--brush-dark)", fontWeight: 700, cursor: "pointer" }}>Criar conta</button>
      </p>
    </AuthShell>
  );
}

function RegisterPage({ directory, onRegister, onNavigate }) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [style, setStyle] = useState(STYLES[0].id);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const usernameTaken = username.trim() && !!directory[slug(username)];
  const emailTaken = email.trim() && Object.values(directory).some((p) => p.email && p.email.toLowerCase() === email.trim().toLowerCase());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const u = slug(username);
    if (!/^[a-z0-9._]{3,20}$/.test(u)) { setError("Usuário deve ter 3–20 caracteres: letras, números, ponto ou underline."); return; }
    if (directory[u]) { setError("Esse nome de usuário já existe. Escolha outro."); return; }
    if (email.trim() && emailTaken) { setError("Esse e-mail já está em uso."); return; }
    if (password.length < 6) { setError("A senha deve ter pelo menos 6 caracteres."); return; }
    if (password !== confirm) { setError("As senhas não coincidem."); return; }

    setLoading(true);
    const passwordHash = await hashPassword(password);
    const newDir = { ...directory };
    newDir[u] = {
      username: u,
      displayName: username.trim(),
      email: email.trim(),
      passwordHash,
      bio: "",
      avatar: "",
      style,
      status: "fechada",
      links: { instagram: "", discord: "", other: "" },
      gallery: [],
      reviews: [],
      coverSeed: u + Date.now(),
      createdAt: Date.now(),
    };
    const ok = await saveDirectory(newDir);
    setLoading(false);
    if (!ok) { setError("Não foi possível salvar. Tente novamente."); return; }
    onRegister(newDir, u);
  };

  return (
    <AuthShell title="Crie sua conta" subtitle="Monte seu perfil artístico em menos de um minuto.">
      <form onSubmit={handleSubmit}>
        <Field label="Nome de usuário">
          <input className="compart-input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ex: luna.ferrari" autoFocus />
          {usernameTaken && <p style={{ color: "#C4453B", fontSize: 12.5, marginTop: 5 }}>Este usuário já está em uso.</p>}
        </Field>
        <Field label="E-mail (opcional)">
          <input className="compart-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
        </Field>
        <Field label="Estilo principal">
          <select className="compart-input" value={style} onChange={(e) => setStyle(e.target.value)}>
            {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Senha">
          <input className="compart-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="mínimo 6 caracteres" />
        </Field>
        <Field label="Confirmar senha">
          <input className="compart-input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="repita a senha" />
        </Field>
        {error && <p style={{ color: "#C4453B", fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <button className="compart-btn-primary" style={{ width: "100%" }} disabled={loading}>{loading ? "Criando…" : "Criar conta"}</button>
      </form>
      <p style={{ fontSize: 13.5, color: "var(--slate)", marginTop: 18, textAlign: "center" }}>
        Já tem conta?{" "}
        <button onClick={() => onNavigate("login")} style={{ background: "none", border: "none", color: "var(--brush-dark)", fontWeight: 700, cursor: "pointer" }}>Entrar</button>
      </p>
    </AuthShell>
  );
}

/* ------------------------------- Profile page ------------------------------- */

function LinkChip({ href, label }) {
  if (!href) return null;
  const safe = /^https?:\/\//i.test(href) ? href : "https://" + href;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className="chip" style={{
      padding: "6px 12px", borderRadius: 999, border: "1.5px solid var(--line)",
      color: "var(--brush-dark)", textDecoration: "none", fontWeight: 600,
    }}>{label}</a>
  );
}

function ReviewForm({ profile, currentUser, onSubmitReview }) {
  const existing = (profile.reviews || []).find((r) => r.reviewer === currentUser.username);
  const [rating, setRating] = useState(existing ? existing.rating : 0);
  const [comment, setComment] = useState(existing ? existing.comment : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (rating < 1) { setError("Escolha de 1 a 5 estrelas."); return; }
    setSaving(true);
    const ok = await onSubmitReview(profile.username, rating, comment);
    setSaving(false);
    if (!ok) { setError("Não foi possível enviar sua avaliação."); return; }
    setDone(true);
    setTimeout(() => setDone(false), 2200);
  };

  return (
    <form onSubmit={handleSubmit} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 16, padding: 18, marginBottom: 20 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
        {existing ? "Editar sua avaliação" : `Avaliar ${profile.displayName || profile.username}`}
      </div>
      <div style={{ marginBottom: 10 }}>
        <StarInput value={rating} onChange={setRating} />
      </div>
      <textarea
        className="compart-input"
        rows={2}
        placeholder="Como foi sua experiência com esse artista? (opcional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        style={{ resize: "vertical", marginBottom: 10 }}
      />
      {error && <p style={{ color: "#C4453B", fontSize: 13, marginBottom: 10 }}>{error}</p>}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button className="compart-btn-primary" disabled={saving}>{saving ? "Enviando…" : existing ? "Atualizar avaliação" : "Enviar avaliação"}</button>
        {done && <span style={{ color: "var(--status-open-text)", fontSize: 13, fontWeight: 600 }}>Avaliação enviada ✓</span>}
      </div>
    </form>
  );
}

function ReviewsList({ reviews }) {
  if (!reviews || reviews.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "34px 20px", color: "var(--slate)", border: "1.5px dashed var(--line)", borderRadius: 16, background: "var(--surface)" }}>
        Ainda não há avaliações — seja o primeiro a avaliar este artista.
      </div>
    );
  }
  const sorted = [...reviews].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {sorted.map((r) => (
        <div key={r.id} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 13.5 }}>{r.reviewerName}</span>
            <Stars value={r.rating} size={13} />
          </div>
          {r.comment && <p style={{ fontSize: 13.5, color: "var(--slate)", marginTop: 6, lineHeight: 1.5 }}>{r.comment}</p>}
        </div>
      ))}
    </div>
  );
}

function ProfilePage({ profile, isOwner, currentUser, onEdit, onBack, onNavigate, onSubmitReview }) {
  if (!profile) {
    return (
      <div style={{ maxWidth: 700, margin: "80px auto", textAlign: "center", color: "var(--slate)" }}>
        <p className="font-display" style={{ fontSize: 22, color: "var(--ink)", marginBottom: 8 }}>Perfil não encontrado</p>
        <button className="compart-btn-ghost" onClick={onBack}>Voltar para a galeria</button>
      </div>
    );
  }
  const gallery = (profile.gallery || []).filter((g) => g.url);
  return (
    <div>
      <div style={{ height: 150, background: `linear-gradient(120deg, var(--brush), var(--coral))`, position: "relative" }} />
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "0 20px 80px" }}>
        <div style={{ display: "flex", gap: 18, alignItems: "flex-end", marginTop: -46, flexWrap: "wrap" }}>
          <Avatar name={profile.displayName || profile.username} url={profile.avatar} size={92} />
          <div style={{ flex: 1, minWidth: 220, paddingBottom: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="font-display" style={{ fontSize: 26, fontWeight: 600 }}>{profile.displayName || profile.username}</h1>
              {isOwner && <button className="compart-btn-primary" onClick={onEdit}>Editar perfil</button>}
            </div>
            <div className="font-mono" style={{ color: "var(--slate)", fontSize: 13.5 }}>@{profile.username}</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 16 }}>
          <StyleTag styleId={profile.style} />
          <StatusPill status={profile.status} />
          <RatingSummary profile={profile} />
        </div>

        {profile.bio && <p style={{ marginTop: 16, color: "var(--ink)", fontSize: 15, maxWidth: 640, lineHeight: 1.6 }}>{profile.bio}</p>}

        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <LinkChip href={profile.links && profile.links.instagram} label="Instagram" />
          <LinkChip href={profile.links && profile.links.other} label="Outro link" />
          {profile.links && profile.links.discord && (
            <span className="chip" style={{ padding: "6px 12px", borderRadius: 999, border: "1.5px solid var(--line)", color: "var(--slate)", fontWeight: 600 }}>Discord: {profile.links.discord}</span>
          )}
        </div>

        <h2 className="font-display" style={{ fontSize: 19, fontWeight: 600, marginTop: 40, marginBottom: 14 }}>Galeria</h2>
        {gallery.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 20px", color: "var(--slate)", border: "1.5px dashed var(--line)", borderRadius: 18, background: "var(--surface)" }}>
            {isOwner ? "Sua galeria está vazia — adicione imagens em \"Editar perfil\"." : "Este artista ainda não adicionou imagens."}
          </div>
        ) : (
          <div style={{ columns: "220px", columnGap: 14 }}>
            {gallery.map((g) => (
              <div key={g.id} style={{ breakInside: "avoid", marginBottom: 14, borderRadius: 14, overflow: "hidden", border: "1px solid var(--line)", background: "var(--surface)" }}>
                <img src={g.url} alt={g.label || "arte"} style={{ width: "100%", display: "block" }} onError={(e) => { e.target.closest("div").style.display = "none"; }} />
                {g.label && <div style={{ padding: "8px 10px", fontSize: 12.5, color: "var(--slate)" }}>{g.label}</div>}
              </div>
            ))}
          </div>
        )}

        <h2 className="font-display" style={{ fontSize: 19, fontWeight: 600, marginTop: 40, marginBottom: 14 }}>Avaliações</h2>

        {!isOwner && currentUser && (
          <ReviewForm profile={profile} currentUser={currentUser} onSubmitReview={onSubmitReview} />
        )}
        {!isOwner && !currentUser && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 16, padding: 16, marginBottom: 20 }}>
            <span style={{ fontSize: 13.5, color: "var(--slate)" }}>Entre na sua conta para avaliar este artista.</span>
            <button className="compart-btn-ghost" onClick={() => onNavigate("login")}>Entrar</button>
          </div>
        )}
        {isOwner && (
          <p style={{ fontSize: 13.5, color: "var(--slate)", marginBottom: 16 }}>Você não pode avaliar seu próprio perfil — veja abaixo o que estão dizendo sobre seu trabalho.</p>
        )}

        <ReviewsList reviews={profile.reviews} />
      </div>
    </div>
  );
}

/* ------------------------------- Edit profile ------------------------------- */

function EditProfilePage({ profile, directory, onSave, onCancel }) {
  const [displayName, setDisplayName] = useState(profile.displayName || profile.username);
  const [bio, setBio] = useState(profile.bio || "");
  const [avatar, setAvatar] = useState(profile.avatar || "");
  const [style, setStyle] = useState(profile.style || STYLES[0].id);
  const [status, setStatus] = useState(profile.status || "fechada");
  const [instagram, setInstagram] = useState((profile.links && profile.links.instagram) || "");
  const [discord, setDiscord] = useState((profile.links && profile.links.discord) || "");
  const [other, setOther] = useState((profile.links && profile.links.other) || "");
  const [gallery, setGallery] = useState(profile.gallery && profile.gallery.length ? profile.gallery : []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const addImage = () => setGallery((g) => [...g, { id: "img" + Date.now() + Math.random(), url: "", label: "" }]);
  const updateImage = (id, field, value) => setGallery((g) => g.map((im) => (im.id === id ? { ...im, [field]: value } : im)));
  const removeImage = (id) => setGallery((g) => g.filter((im) => im.id !== id));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!displayName.trim()) { setError("O nome de exibição não pode ficar vazio."); return; }
    setSaving(true);
    const newDir = { ...directory };
    newDir[profile.username] = {
      ...profile,
      displayName: displayName.trim(),
      bio: bio.trim(),
      avatar: avatar.trim(),
      style,
      status,
      links: { instagram: instagram.trim(), discord: discord.trim(), other: other.trim() },
      gallery: gallery.filter((g) => g.url.trim()).map((g) => ({ ...g, url: g.url.trim(), label: g.label.trim() })),
      seeded: false,
    };
    const ok = await saveDirectory(newDir);
    setSaving(false);
    if (!ok) { setError("Não foi possível salvar as alterações."); return; }
    onSave(newDir);
  };

  return (
    <div style={{ maxWidth: 680, margin: "0 auto", padding: "40px 20px 90px" }}>
      <h1 className="font-display" style={{ fontSize: 26, fontWeight: 600, marginBottom: 4 }}>Editar perfil</h1>
      <p style={{ color: "var(--slate)", fontSize: 14, marginBottom: 26 }}>@{profile.username} — essas informações aparecem publicamente na sua página.</p>

      <form onSubmit={handleSubmit}>
        <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 18, padding: 22, marginBottom: 18 }}>
          <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 16 }}>
            <Avatar name={displayName} url={avatar} size={64} />
            <div style={{ flex: 1 }}>
              <Field label="URL da foto de perfil (opcional)">
                <input className="compart-input" value={avatar} onChange={(e) => setAvatar(e.target.value)} placeholder="https://…" />
              </Field>
            </div>
          </div>
          <Field label="Nome de exibição">
            <input className="compart-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label="Descrição curta">
            <textarea className="compart-input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Conte sobre seu estilo, prazos e o que você gosta de desenhar." style={{ resize: "vertical" }} />
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Field label="Estilo principal">
              <select className="compart-input" value={style} onChange={(e) => setStyle(e.target.value)}>
                {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Status de comissão">
              <select className="compart-input" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="aberta">Aberta</option>
                <option value="fechada">Fechada</option>
              </select>
            </Field>
          </div>
        </div>

        <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 18, padding: 22, marginBottom: 18 }}>
          <h3 className="font-display" style={{ fontSize: 17, marginBottom: 14 }}>Links externos</h3>
          <Field label="Instagram"><input className="compart-input" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="https://instagram.com/seuusuario" /></Field>
          <Field label="Discord"><input className="compart-input" value={discord} onChange={(e) => setDiscord(e.target.value)} placeholder="seuusuario#0000" /></Field>
          <Field label="Outro link"><input className="compart-input" value={other} onChange={(e) => setOther(e.target.value)} placeholder="https://…" /></Field>
        </div>

        <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 18, padding: 22, marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 className="font-display" style={{ fontSize: 17 }}>Galeria</h3>
            <button type="button" className="compart-btn-ghost" onClick={addImage}>+ Adicionar imagem</button>
          </div>
          {gallery.length === 0 && <p style={{ color: "var(--slate)", fontSize: 13.5 }}>Cole links de imagens (Imgur, Postimages, etc.) para montar sua galeria.</p>}
          {gallery.map((g) => (
            <div key={g.id} style={{ display: "flex", gap: 8, marginBottom: 10, alignItems: "flex-start" }}>
              <div style={{ flex: 2 }}>
                <input className="compart-input" value={g.url} onChange={(e) => updateImage(g.id, "url", e.target.value)} placeholder="https://…imagem.jpg" />
              </div>
              <div style={{ flex: 1 }}>
                <input className="compart-input" value={g.label} onChange={(e) => updateImage(g.id, "label", e.target.value)} placeholder="legenda (opcional)" />
              </div>
              <button type="button" onClick={() => removeImage(g.id)} className="compart-btn-ghost" style={{ padding: "9px 14px" }}>Remover</button>
            </div>
          ))}
        </div>

        {error && <p style={{ color: "#C4453B", fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <div style={{ display: "flex", gap: 10 }}>
          <button className="compart-btn-primary" disabled={saving}>{saving ? "Salvando…" : "Salvar alterações"}</button>
          <button type="button" className="compart-btn-ghost" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------- App root ------------------------------- */

export default function App() {
  const [ready, setReady] = useState(false);
  const [directory, setDirectory] = useState({});
  const [currentUser, setCurrentUser] = useState(null);
  const [view, setView] = useState("home");
  const [activeUsername, setActiveUsername] = useState(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    (async () => {
      let dir = await loadDirectory();
      if (!dir || Object.keys(dir).length === 0) {
        dir = seedDirectory();
        await saveDirectory(dir);
      }
      const session = await loadSession();
      setDirectory(dir);
      if (session && session.username && dir[session.username]) {
        setCurrentUser(dir[session.username]);
      }
      const savedTheme = await loadTheme();
      if (savedTheme) {
        setDark(savedTheme === "dark");
      } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setDark(true);
      }
      setReady(true);
    })();
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((d) => {
      const next = !d;
      saveTheme(next ? "dark" : "light");
      return next;
    });
  }, []);

  const navigate = useCallback((v, username) => {
    setView(v);
    if (username) setActiveUsername(username);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleLogin = useCallback((username) => {
    setCurrentUser(directory[username]);
    saveSession(username);
    navigate("profile", username);
  }, [directory, navigate]);

  const handleRegister = useCallback((newDir, username) => {
    setDirectory(newDir);
    setCurrentUser(newDir[username]);
    saveSession(username);
    navigate("edit");
  }, [navigate]);

  const handleLogout = useCallback(() => {
    setCurrentUser(null);
    clearSession();
    navigate("home");
  }, [navigate]);

  const handleSaveProfile = useCallback((newDir) => {
    setDirectory(newDir);
    setCurrentUser(newDir[currentUser.username]);
    navigate("profile", currentUser.username);
  }, [currentUser, navigate]);

  const handleSubmitReview = useCallback(async (artistUsername, rating, comment) => {
    if (!currentUser) return false;
    const target = directory[artistUsername];
    if (!target) return false;
    const reviews = target.reviews ? [...target.reviews] : [];
    const idx = reviews.findIndex((r) => r.reviewer === currentUser.username);
    const entry = {
      id: idx >= 0 ? reviews[idx].id : "rev" + Date.now(),
      reviewer: currentUser.username,
      reviewerName: currentUser.displayName || currentUser.username,
      rating,
      comment: (comment || "").trim(),
      createdAt: Date.now(),
    };
    if (idx >= 0) reviews[idx] = entry; else reviews.push(entry);
    const newDir = { ...directory, [artistUsername]: { ...target, reviews } };
    const ok = await saveDirectory(newDir);
    if (ok) setDirectory(newDir);
    return ok;
  }, [directory, currentUser]);

  if (!ready) {
    return (
      <div className={`compart-root${dark ? " dark" : ""}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
        <GlobalStyle />
        <div style={{ color: "var(--slate)", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Carregando a galeria…</div>
      </div>
    );
  }

  let content = null;
  if (view === "home") {
    content = <Home directory={directory} onOpenProfile={(u) => navigate("profile", u)} />;
  } else if (view === "login") {
    content = <LoginPage directory={directory} onLogin={handleLogin} onNavigate={navigate} />;
  } else if (view === "register") {
    content = <RegisterPage directory={directory} onRegister={handleRegister} onNavigate={navigate} />;
  } else if (view === "profile") {
    const profile = directory[activeUsername];
    content = (
      <ProfilePage
        profile={profile}
        isOwner={!!currentUser && currentUser.username === activeUsername}
        currentUser={currentUser}
        onEdit={() => navigate("edit")}
        onBack={() => navigate("home")}
        onNavigate={navigate}
        onSubmitReview={handleSubmitReview}
      />
    );
  } else if (view === "edit" && currentUser) {
    content = (
      <EditProfilePage
        profile={directory[currentUser.username]}
        directory={directory}
        onSave={handleSaveProfile}
        onCancel={() => navigate("profile", currentUser.username)}
      />
    );
  }

  return (
    <div className={`compart-root${dark ? " dark" : ""}`}>
      <GlobalStyle />
      <Nav view={view} currentUser={currentUser} onNavigate={navigate} onLogout={handleLogout} dark={dark} onToggleTheme={toggleTheme} />
      {content}
    </div>
  );
}
