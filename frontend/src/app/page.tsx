
"use client";

import { useEffect, useRef, useState } from "react";

const API = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function Home() {
  const [screen, setScreen] = useState<"welcome" | "login" | "signup" | "app">("welcome");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState("500");
  const [token, setToken] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [demo, setDemo] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [showProfile, setShowProfile] = useState(false);
  const recognition = useRef<any>(null);

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      setToken(saved);
      setScreen("app");
    }
  }, []);

  async function request(path: string, body: any, auth = false) {
    const response = await fetch(`${API}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || data.message || "Request failed");
    return data;
  }

  async function authenticate(mode: "login" | "signup") {
    setBusy(true);
    setError("");
    try {
      const data = await request(
        mode === "login" ? "/api/auth/login" : "/api/auth/signup",
        mode === "login"
          ? { email, password }
          : { name, email, password, city, diet, allergens: [], default_budget: Number(budget) }
      );
      const access = data.access_token || data.token;
      if (!access) throw new Error("Authentication succeeded but no access token was returned.");
      localStorage.setItem("twiggy_token", access);
      setToken(access);
      setScreen("app");
      setMessages([{ role: "assistant", content: `Welcome${name ? `, ${name}` : ""}! 🌿 I'm Twiggy, your AI food companion. What would you like to eat today?` }]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function startDemo() {
    setBusy(true);
    setError("");
    try {
      const data = await request("/api/eval/token", {
        diet,
        allergens: [],
        city,
        budget: Number(budget),
      });
      const access = data.token || data.access_token;
      if (!access) throw new Error("Demo token was not returned.");
      localStorage.setItem("twiggy_token", access);
      setToken(access);
      setDemo(true);
      setScreen("app");
      setMessages([
        { role: "assistant", content: `Welcome to the Twiggy Genie demo! 🌿\n\nI'll help you discover food, explore menus and build a cart. No order will be placed during this guided demo.\n\nTry asking: "Find vegetarian restaurants in Bengaluru under ₹500."` },
      ]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function refreshCart() {
    if (!token) return;
    try {
      const r = await fetch(`${API}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) setCart(await r.json());
    } catch {
      // Keep the previous cart visible if refresh fails.
    }
  }

  async function sendMessage(text = input) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    const next = [...messages, { role: "user" as const, content: message }];
    setMessages(next);
    setBusy(true);
    setError("");
    try {
      const data = await request(
        "/api/genie/chat",
        {
          message,
          history: next.map((m) => ({ role: m.role, content: m.content })),
        },
        true
      );
      const answer = data.response || "I couldn't generate a response. Please try again.";
      setMessages([...next, { role: "assistant", content: answer }]);
      if (speaking) speak(answer);
      await refreshCart();
    } catch (e: any) {
      setMessages([...next, { role: "assistant", content: `Sorry, something went wrong: ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  function speak(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setError("Speech playback is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 1;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  function startVoice() {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice input is not supported here. Please use Chrome or Edge.");
      return;
    }
    const r = new SpeechRecognition();
    r.lang = language;
    r.interimResults = false;
    r.onresult = (event: any) => {
      const spoken = event.results[0][0].transcript;
      setInput(spoken);
      setVoice(false);
    };
    r.onerror = () => {
      setVoice(false);
      setError("Microphone could not hear you. Check browser microphone permission.");
    };
    r.onend = () => setVoice(false);
    recognition.current = r;
    setVoice(true);
    r.start();
  }

  function logout() {
    localStorage.removeItem("twiggy_token");
    window.speechSynthesis?.cancel();
    setToken("");
    setCart(null);
    setMessages([]);
    setDemo(false);
    setScreen("welcome");
  }

  const demoSteps = [
    "Find vegetarian restaurants in Bengaluru under ₹500.",
    "Show me the full menu of Chaat Hub 1.",
    "Add Mysore Masala Dosa to my cart.",
  ];

  return (
    <main className="min-h-screen bg-[#f7f8f3] text-[#18372b]">
      <header className="sticky top-0 z-30 border-b border-[#e5ebdf] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <button onClick={() => setScreen(token ? "app" : "welcome")} className="flex items-center gap-2 text-2xl font-black tracking-tight">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#dff4ce]">🌿</span>
            Twiggy<span className="text-[#72a64f]">.</span>
          </button>
          <div className="flex items-center gap-3">
            {screen === "app" ? (
              <>
                {demo && <span className="hidden rounded-full bg-[#fff2ce] px-3 py-1 text-xs font-bold text-[#8b641c] sm:inline">DEMO MODE</span>}
                <button onClick={() => setShowProfile(!showProfile)} className="rounded-full border border-[#e5ebdf] px-4 py-2 text-sm font-semibold">Profile</button>
                <button onClick={logout} className="rounded-full bg-[#18372b] px-4 py-2 text-sm font-semibold text-white">Log out</button>
              </>
            ) : (
              <>
                <button onClick={() => { setScreen("login"); setError(""); }} className="px-3 py-2 text-sm font-semibold">Log in</button>
                <button onClick={() => { setScreen("signup"); setError(""); }} className="rounded-full bg-[#18372b] px-5 py-2.5 text-sm font-bold text-white">Create account</button>
              </>
            )}
          </div>
        </div>
      </header>

      {screen === "welcome" && (
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="inline-flex rounded-full bg-[#e5f2dc] px-4 py-2 text-xs font-extrabold uppercase tracking-[.18em] text-[#56813e]">Your AI food companion</span>
            <h1 className="mt-7 text-5xl font-black leading-[1.08] tracking-tight sm:text-7xl">Cravings meet <span className="text-[#75a84e]">intelligence.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#66766c]">Discover restaurants, explore menus and build your perfect meal. Just tell Twiggy what you're craving.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <button onClick={() => setScreen("signup")} className="rounded-full bg-[#18372b] px-7 py-4 font-bold text-white shadow-lg shadow-green-950/15 transition hover:-translate-y-1">Get started →</button>
              <button onClick={startDemo} disabled={busy} className="rounded-full border border-[#d6dfd1] bg-white px-7 py-4 font-bold transition hover:bg-[#edf5e8]">{busy ? "Starting demo..." : "▶ Try live demo"}</button>
            </div>
            <div className="mt-10 flex flex-wrap gap-5 text-sm font-semibold text-[#66766c]">
              <span>✓ Smart food discovery</span><span>✓ Dietary-aware choices</span><span>✓ MCP powered</span>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-5 rounded-[3rem] bg-[#dceecf] blur-2xl" />
            <div className="relative overflow-hidden rounded-[2.5rem] bg-[#193b2d] p-7 text-white shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#c7e7ad]">🌿 TWIGGY GENIE</span>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs">● AI ONLINE</span>
              </div>
              <div className="py-12 text-center">
                <div className="text-8xl">🥗</div>
                <h2 className="mt-5 text-3xl font-black">What's on your mind?</h2>
                <p className="mt-3 text-[#c5d7c9]">One conversation. A world of food.</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-sm text-[#e0eadf]">"Find me something delicious and vegetarian under ₹500."</p>
                <div className="mt-4 flex justify-end"><span className="rounded-xl bg-[#b7e58d] px-4 py-2 text-sm font-black text-[#193b2d]">Ask Twiggy ↗</span></div>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs text-[#d7e8d9]">
                <div className="rounded-xl bg-white/10 p-3">🍜<br/>Discover</div>
                <div className="rounded-xl bg-white/10 p-3">🛒<br/>Add to cart</div>
                <div className="rounded-xl bg-white/10 p-3">🎙️<br/>Talk to AI</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {(screen === "login" || screen === "signup") && (
        <section className="mx-auto grid min-h-[calc(100vh-80px)] max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-2">
          <div className="hidden md:block">
            <span className="text-sm font-extrabold uppercase tracking-[.2em] text-[#76a653]">Welcome to Twiggy</span>
            <h1 className="mt-5 text-5xl font-black leading-tight">{screen === "login" ? "Your next delicious meal starts here." : "Let's make every craving count."}</h1>
            <p className="mt-5 text-lg leading-8 text-[#718076]">A smarter way to discover food, tailored to your tastes and preferences.</p>
            <div className="mt-8 rounded-3xl bg-[#e7f1df] p-7 text-5xl">🥑 🍜 🥗</div>
          </div>
          <div className="mx-auto w-full max-w-md rounded-[2rem] border border-[#e7ebdf] bg-white p-8 shadow-xl shadow-green-950/5">
            <h2 className="text-3xl font-black">{screen === "login" ? "Welcome back" : "Create your account"}</h2>
            <p className="mt-2 text-sm text-[#78847b]">{screen === "login" ? "Log in to continue your food journey." : "A few details and you're ready to explore."}</p>
            <form className="mt-7 space-y-4" onSubmit={(e) => { e.preventDefault(); authenticate(screen === "login" ? "login" : "signup"); }}>
              {screen === "signup" && <label className="block text-sm font-bold">Your name<input required value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" className="mt-2 w-full rounded-xl border border-[#dfe6dc] px-4 py-3 font-normal outline-none focus:border-[#78a957]" /></label>}
              <label className="block text-sm font-bold">Email address<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="mt-2 w-full rounded-xl border border-[#dfe6dc] px-4 py-3 font-normal outline-none focus:border-[#78a957]" /></label>
              <label className="block text-sm font-bold">Password<input required type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" className="mt-2 w-full rounded-xl border border-[#dfe6dc] px-4 py-3 font-normal outline-none focus:border-[#78a957]" /></label>
              {screen === "signup" && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-bold">City<select value={city} onChange={e => setCity(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe6dc] bg-white px-3 py-3 font-normal">{["Bengaluru","Chennai","Delhi","Hyderabad","Mumbai","Pune"].map(c => <option key={c}>{c}</option>)}</select></label>
                  <label className="text-sm font-bold">Food preference<select value={diet} onChange={e => setDiet(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe6dc] bg-white px-3 py-3 font-normal"><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option></select></label>
                </div>
              )}
              {screen === "signup" && <label className="block text-sm font-bold">Default budget (₹)<input type="number" min="1" value={budget} onChange={e => setBudget(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe6dc] px-4 py-3 font-normal" /></label>}
              {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <button disabled={busy} className="w-full rounded-xl bg-[#18372b] py-4 font-bold text-white transition hover:bg-[#28543e] disabled:opacity-50">{busy ? "Please wait..." : screen === "login" ? "Log in →" : "Create my account →"}</button>
            </form>
            <p className="mt-6 text-center text-sm text-[#718076]">{screen === "login" ? "New to Twiggy?" : "Already have an account?"} <button onClick={() => { setError(""); setScreen(screen === "login" ? "signup" : "login"); }} className="font-bold text-[#659344]">{screen === "login" ? "Create account" : "Log in"}</button></p>
            <button onClick={() => setScreen("welcome")} className="mt-4 w-full text-sm text-[#829087]">← Back home</button>
          </div>
        </section>
      )}

      {screen === "app" && (
        <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-bold text-[#79a65b]">YOUR FOOD SPACE</p><h1 className="text-3xl font-black">Let's eat something good. 🌿</h1></div>
            <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold shadow-sm">📍 {city}</div>
          </div>

          {showProfile && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e1e9dc] bg-white p-4"><div><b>Food profile</b><p className="text-sm text-[#77847a]">{diet} · Budget ₹{budget} · {demo ? "Guest demo" : email}</p></div><button onClick={logout} className="text-sm font-bold text-red-600">Sign out</button></div>}

          <div className="grid gap-5 lg:grid-cols-[1fr_330px]">
            <div className="overflow-hidden rounded-[2rem] border border-[#e5eadf] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-[#edf0e9] px-5 py-4">
                <div><h2 className="font-black">Chat with Twiggy</h2><p className="text-xs text-[#829087]">AI food assistant · MCP connected</p></div>
                <span className="rounded-full bg-[#e8f5df] px-3 py-1 text-xs font-bold text-[#59823d]">● ONLINE</span>
              </div>
              <div className="flex min-h-[400px] flex-col gap-4 p-5 sm:p-7">
                {messages.map((m, i) => (
                  <div key={i} className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-7 ${m.role === "user" ? "ml-auto rounded-br-sm bg-[#18372b] text-white" : "mr-auto rounded-bl-sm bg-[#f0f5eb] text-[#294234]"}`}>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider opacity-60">{m.role === "user" ? "You" : "🌿 Twiggy Genie"}</p>
                    {m.content}
                    {m.role === "assistant" && <button onClick={() => speak(m.content)} className="ml-2 text-xs font-bold text-[#679447]">🔊 Listen</button>}
                  </div>
                ))}
                {busy && <div className="mr-auto rounded-2xl bg-[#f0f5eb] px-5 py-3 text-sm text-[#66805d]">Twiggy is thinking... ✨</div>}
                {messages.length === 1 && (
                  <div className="mt-auto">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#89958a]">Try asking</p>
                    <div className="flex flex-wrap gap-2">{["Find vegetarian restaurants under ₹500","Show me the menu of Chaat Hub 1","I want something spicy"].map(s => <button key={s} onClick={() => sendMessage(s)} className="rounded-full border border-[#e0e9d9] px-3 py-2 text-xs font-semibold hover:bg-[#eff6e9]">{s}</button>)}</div>
                  </div>
                )}
              </div>
              {error && <p className="mx-5 mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <div className="border-t border-[#edf0e9] bg-[#fbfcf9] p-4">
                <div className="flex items-center gap-2">
                  <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") sendMessage(); }} placeholder="Tell Twiggy what you're craving..." className="min-w-0 flex-1 rounded-full border border-[#e1e8dc] bg-white px-5 py-3 text-sm outline-none focus:border-[#82ad61]" />
                  <button title="Voice input" onClick={startVoice} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${voice ? "animate-pulse bg-red-500 text-white" : "bg-[#e7f1df] text-[#426a35]"}`}>🎙️</button>
                  <button onClick={() => sendMessage()} disabled={busy || !input.trim()} className="rounded-full bg-[#18372b] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">Send ↑</button>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8b968d]">
                  <label className="flex items-center gap-2">Voice language <select value={language} onChange={e => setLanguage(e.target.value)} className="rounded-lg border border-[#e1e8dc] bg-white px-2 py-1"><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option></select></label>
                  <button onClick={() => setSpeaking(!speaking)} className="font-bold text-[#648d49]">{speaking ? "🔊 Voice replies on" : "🔇 Voice replies off"}</button>
                </div>
              </div>
            </div>

            <aside className="space-y-5">
              <div className="rounded-[2rem] border border-[#e5eadf] bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between"><h3 className="font-black">🛒 Live cart</h3><button onClick={refreshCart} className="text-xs font-bold text-[#6b984d]">Refresh ↻</button></div>
                {cart ? <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#f5f7f1] p-3 text-xs">{JSON.stringify(cart, null, 2)}</pre> : <p className="mt-4 rounded-xl bg-[#f5f7f1] p-5 text-center text-sm text-[#849087]">Your cart will appear here after adding dishes.</p>}
              </div>
              <div className="rounded-[2rem] bg-[#193b2d] p-5 text-white">
                <h3 className="font-black">✨ Your demo journey</h3>
                <p className="mt-2 text-sm text-[#c8d9c9]">Explore Twiggy's main features step by step.</p>
                <div className="mt-4 space-y-2">{demoSteps.map((s, i) => <button key={s} onClick={() => sendMessage(s)} className="flex w-full items-start gap-3 rounded-xl bg-white/10 p-3 text-left text-xs leading-5 hover:bg-white/20"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#bce493] font-black text-[#193b2d]">{i+1}</span>{s}</button>)}</div>
                <p className="mt-4 text-[11px] text-[#c8d9c9]">Demo mode does not automatically place orders. Always review before confirming.</p>
              </div>
              <div className="rounded-[2rem] border border-[#e5eadf] bg-white p-5">
                <h3 className="font-black">🛡️ Safe ordering</h3>
                <p className="mt-2 text-sm leading-6 text-[#78867b]">Dietary preferences, allergens and order confirmations are checked by the backend.</p>
              </div>
            </aside>
          </div>
        </section>
      )}

      <footer className="border-t border-[#e6ebdf] bg-white px-5 py-7 text-center text-xs text-[#8a958b]">
        <b className="text-[#527541]">🌿 Twiggy Genie</b> · AI Food Ordering · Powered by Gemini + MCP
      </footer>
    </main>
  );
}
