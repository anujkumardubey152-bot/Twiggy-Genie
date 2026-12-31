
"use client";

import { useEffect, useRef, useState } from "react";
import GoogleSignInButton from "./GoogleSignInButton";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "https://twiggy-genie-6c2h.onrender.com"
).replace(/\/$/, "");

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Screen = "home" | "login" | "signup" | "app";

type FoodItem = {
  id: string;
  name: string;
  restaurant: string;
  price: number;
  rating?: number;
  image: string;
};

function foodImage(name: string) {
  const value = name.toLowerCase();
  const commons = (filename: string) =>
    `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=900`;

  // Dish-specific photographs sourced from Wikimedia Commons.
  if (value.includes("peanut chikki")) return commons("Peanut chikki, a popular foodstuff of jaggery and peanut is available commercially all over India.jpg");
  if (value.includes("dosa")) return commons("Mysore Masala Dosa.jpg");
  if (value.includes("schezwan")) return commons("Fried rice schezwan style.jpg");
  if (value.includes("jeera rice")) return commons("Jeera_rice.jpg");
  if (value.includes("manchurian")) return commons("Manchurian.jpg");
  if (value.includes("bhel")) return commons("Bhel Puri.jpg");
  if (value.includes("dal makhani")) return commons("Dal-Makhani.jpg");
  if (value.includes("gulab jamun")) return commons("Gulabjamuns.jpg");
  if (value.includes("chole bhature")) return commons("CHOLE BHATURE.JPG");
  if (value.includes("dabeli")) return commons("Dabeli-rajasthan-1.jpg");
  if (value.includes("chilli paneer") || value.includes("chili paneer")) return commons("Chili paneer.jpg");
  if (value.includes("rasmalai")) return commons("Rasmalai- Indian dessert.JPG");
  if (value.includes("pizza")) return "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=900&auto=format&fit=crop";
  if (value.includes("burger")) return "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=900&auto=format&fit=crop";
  if (value.includes("biryani") || value.includes("pulao")) return "https://images.unsplash.com/photo-1563379091339-03246963d96c?w=900&auto=format&fit=crop";
  if (value.includes("noodle") || value.includes("pasta") || value.includes("chowmein")) return "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=900&auto=format&fit=crop";
  if (value.includes("sandwich") || value.includes("wrap")) return "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=900&auto=format&fit=crop";
  return "";
}

function extractFoodItems(results: any[] = []): FoodItem[] {
  const found: FoodItem[] = [];
  const addDish = (dish: any, restaurant: string, restaurantRating?: number) => {
    if (!dish || !dish.name || dish.price === undefined) return;
    const name = String(dish.name);
    const image = dish.image_url || dish.image || dish.photo_url;
    found.push({
      id: String(dish.id || dish.dish_id || name + restaurant),
      name,
      restaurant,
      price: Number(dish.price),
      rating: Number(dish.rating || restaurantRating) || undefined,
      image: typeof image === "string" && (image.startsWith("https://") || image.startsWith("http://")) ? image : foodImage(name),
    });
  };
  const visit = (value: any, parentRestaurant = "Restaurant") => {
    if (!value) return;
    if (typeof value === "string") {
      try { visit(JSON.parse(value), parentRestaurant); } catch { /* Ignore plain text MCP output. */ }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((entry) => visit(entry, parentRestaurant));
      return;
    }
    if (typeof value !== "object") return;
    const restaurant = String(value.restaurant?.name || value.restaurant_name || parentRestaurant);
    if (Array.isArray(value.dishes)) {
      value.dishes.forEach((dish: any) => addDish(dish, restaurant, value.restaurant?.rating));
    }
    if (Array.isArray(value.restaurants)) {
      value.restaurants.forEach((entry: any) => {
        if (entry.recommended_dish) addDish(entry.recommended_dish, String(entry.name || "Restaurant"), entry.rating);
      });
    }
    if (value.name && value.price !== undefined) addDish(value, parentRestaurant);
    if (value.structuredContent) visit(value.structuredContent, restaurant);
    if (value.result) visit(value.result, restaurant);
  };
  results.forEach((entry) => visit(entry?.data));
  return found.filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState("500");
  const [address, setAddress] = useState("");
  const [allergens, setAllergens] = useState("");

  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("en-IN");
  const recognitionRef = useRef<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [tools, setTools] = useState<string[]>([]);
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [pendingApproval, setPendingApproval] = useState<any>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const savedToken = localStorage.getItem("twiggy_token");

    if (savedToken) {
      setToken(savedToken);
      setScreen("app");
    }
  }, []);

  async function apiPost(path: string, body: any, authToken?: string) {
    const response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken
          ? { Authorization: `Bearer ${authToken}` }
          : {}),
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail || data.message || `Request failed (${response.status})`
      );
    }

    return data;
  }

  function enterApp(newToken: string) {
    if (!newToken) {
      throw new Error("The server did not return an authentication token.");
    }

    localStorage.setItem("twiggy_token", newToken);
    setToken(newToken);
    setMessages([]);
    setCart(null);
    setTools([]);
    setFoodItems([]);
    setError("");
    setScreen("app");
  }

  // GUEST DEMO: no account or password required.
  async function startDemo() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const data = await apiPost("/api/eval/token", {
        city,
        diet,
        allergens: allergens
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        budget: Number(budget) || 500,
      });

      enterApp(data.token);
    } catch (err: any) {
      setError(err.message || "Could not start the demo.");
    } finally {
      setLoading(false);
    }
  }

  async function login() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const data = await apiPost("/api/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      enterApp(data.token);
    } catch (err: any) {
      setError(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleCredential(credential: string) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiPost("/api/auth/google", {
        credential,
        city,
        diet,
        allergens: allergens.split(",").map((item) => item.trim()).filter(Boolean),
        budget: Number(budget) || 500,
        address: address.trim() || null,
      });
      enterApp(data.token);
    } catch (err: any) {
      setError(err.message || "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function signup() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const data = await apiPost("/api/auth/signup", {
        email: email.trim().toLowerCase(),
        password,
        city,
        diet,
        allergens: allergens
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        budget: Number(budget) || 500,
        address: address.trim() || `Delivery address, ${city}`,
      });

      enterApp(data.token);
    } catch (err: any) {
      setError(err.message || "Account creation failed.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshCart() {
    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/api/cart`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        setCart(await response.json());
      }
    } catch {
      // Cart can be refreshed again later.
    }
  }

  function startVoiceInput() {
    if (typeof window === "undefined") return;

    if (voiceListening) {
      recognitionRef.current?.stop();
      setVoiceListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Voice input is not supported in this browser. Please use Google Chrome or Microsoft Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = voiceLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => {
      setVoiceListening(true);
      setError("");
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) setMessage(transcript);
    };
    recognition.onerror = (event: any) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone permission was blocked. Allow microphone access in your browser."
          : "I couldn't hear that clearly. Please try again."
      );
    };
    recognition.onend = () => setVoiceListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  }

  function speakReply(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setError("Read aloud is not supported in this browser.");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voiceLanguage;
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }

  function findOrderPreview(value: any): any {
    if (!value) return null;
    if (typeof value === "string") { try { return findOrderPreview(JSON.parse(value)); } catch { return null; } }
    if (Array.isArray(value)) { for (const item of value) { const found = findOrderPreview(item); if (found) return found; } return null; }
    if (typeof value !== "object") return null;
    if (value.confirmation_id && value.requires_user_approval) return value;
    for (const key of ["structuredContent", "result", "data"]) { const found = findOrderPreview(value[key]); if (found) return found; }
    return null;
  }

  async function submitOrderApproval(approvalType: "standard" | "high_value") {
    if (!pendingApproval || !token || approvalBusy) return;
    setApprovalBusy(true);
    setError("");
    try {
      const result = await apiPost("/api/orders/" + pendingApproval.confirmation_id + "/approve", { approval_type: approvalType }, token);
      setPendingApproval((current: any) => current ? { ...current, standard_approved: result.standard_approved, high_value_approved: result.high_value_approved, ready_to_place: result.ready_to_place } : null);
    } catch (err: any) { setError(err.message || "Could not record order approval."); }
    finally { setApprovalBusy(false); }
  }

  async function sendMessage() {
    const text = message.trim();

    if (!text || loading || !token) return;

    const updatedMessages = [
      ...messages,
      { role: "user" as const, content: text },
    ];

    setMessages(updatedMessages);
    setMessage("");
    setLoading(true);
    setError("");
    setTools([]);

    try {
      const data = await apiPost(
        "/api/genie/chat",
        {
          message: text,
          history: messages,
        },
        token
      );

      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: data.response || "I couldn't generate a response.",
        },
      ]);

      setTools(data.tool_calls || []);
      const preview = findOrderPreview(data.tool_results || []);
      if (preview) setPendingApproval({ ...preview, standard_approved: false, high_value_approved: false, ready_to_place: false });
      setFoodItems(extractFoodItems(data.tool_results || []));
      await refreshCart();
    } catch (err: any) {
      setError(err.message || "Chat request failed.");
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("twiggy_token");
    setToken("");
    setMessages([]);
    setCart(null);
    setTools([]);
    setFoodItems([]);
    setPendingApproval(null);
    setPassword("");
    setScreen("home");
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-[#111811] p-3 text-white outline-none focus:border-green-500";

  const buttonClass =
    "w-full rounded-xl bg-[#a5d66d] p-3 font-bold text-[#14200e] transition hover:bg-[#b9e78a] disabled:opacity-50";

  return (
    <main className="min-h-screen bg-[#101710] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <button
            onClick={() => setScreen("home")}
            className="text-2xl font-bold tracking-tight text-[#b5df87]"
          >
            🌿 Twiggy.
          </button>

          {screen === "home" && (
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setError("");
                  setScreen("login");
                }}
                className="rounded-xl px-4 py-2 hover:bg-white/10"
              >
                Log in
              </button>

              <button
                onClick={() => {
                  setError("");
                  setScreen("signup");
                }}
                className="rounded-xl bg-[#a5d66d] px-4 py-2 font-semibold text-black"
              >
                Create account
              </button>
            </div>
          )}

          {screen === "app" && (
            <button
              onClick={logout}
              className="rounded-xl border border-white/20 px-4 py-2 text-sm"
            >
              Exit
            </button>
          )}
        </div>
      </header>

      {screen === "home" && (
        <section className="mx-auto grid min-h-[75vh] max-w-7xl items-center gap-12 px-6 py-16 md:grid-cols-2">
          <div>
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.3em] text-[#a5d66d]">
              Food discovery, reimagined
            </p>

            <h1 className="text-5xl font-bold leading-tight md:text-7xl">
              Your next delicious meal starts here.
            </h1>

            <p className="mt-6 max-w-xl text-lg leading-8 text-gray-400">
              A smarter way to discover food, tailored to your tastes
              and preferences. Meet your personal AI food assistant.
            </p>

            <div className="mt-8 flex flex-wrap gap-3 text-3xl">
              🥑 🍜 🥗 🍕
            </div>

            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <button
                onClick={startDemo}
                disabled={loading}
                className="rounded-xl bg-[#a5d66d] px-8 py-4 font-bold text-[#14200e] hover:bg-[#b9e78a] disabled:opacity-50"
              >
                {loading ? "Starting demo..." : "Try live demo →"}
              </button>

              <button
                onClick={() => setScreen("signup")}
                className="rounded-xl border border-white/20 px-8 py-4 font-semibold hover:bg-white/10"
              >
                Get started
              </button>
            </div>

            <p className="mt-4 text-sm text-gray-500">
              No account required. Explore Twiggy instantly.
            </p>

            {error && (
              <p className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#192319] p-8 shadow-2xl">
            <div className="mb-8 flex items-center justify-between">
              <span className="font-semibold text-[#b5df87]">
                🌿 Twiggy Genie
              </span>
              <span className="rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400">
                AI Assistant
              </span>
            </div>

            <div className="rounded-2xl bg-[#101710] p-5">
              <p className="text-sm text-gray-400">You</p>
              <p className="mt-2">
                Find vegetarian restaurants under ₹500.
              </p>
            </div>

            <div className="mt-4 rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
              <p className="text-sm text-[#a5d66d]">Twiggy Genie</p>
              <p className="mt-2 leading-7 text-gray-300">
                Absolutely! I'll find delicious vegetarian options
                that match your budget. 🥗
              </p>
            </div>

            <p className="mt-8 text-center text-sm text-gray-500">
              Powered by Gemini + Model Context Protocol
            </p>
          </div>
        </section>
      )}

      {(screen === "login" || screen === "signup") && (
        <section className="mx-auto flex min-h-[75vh] max-w-lg items-center px-6 py-12">
          <div className="w-full rounded-3xl border border-white/10 bg-[#192319] p-8">
            <h1 className="text-3xl font-bold">
              {screen === "login" ? "Welcome back" : "Create your account"}
            </h1>

            <p className="mb-7 mt-2 text-gray-400">
              {screen === "login"
                ? "Log in to continue your food journey."
                : "Set up your personal food preferences."}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (screen === "login") login();
                else signup();
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-2 block text-sm">Email address</label>
                <input
                  className={inputClass}
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm">Password</label>
                <input
                  className={inputClass}
                  type="password"
                  required
                  minLength={screen === "signup" ? 8 : undefined}
                  autoComplete={
                    screen === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
              </div>

              {screen === "signup" && (
                <>
                  <div>
                    <label className="mb-2 block text-sm">City</label>
                    <select
                      className={inputClass}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    >
                      {[
                        "Bengaluru",
                        "Chennai",
                        "Delhi",
                        "Hyderabad",
                        "Mumbai",
                        "Pune",
                      ].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">Food preference</label>
                    <select
                      className={inputClass}
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-vegetarian</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">Budget (₹)</label>
                    <input
                      className={inputClass}
                      type="number"
                      min="1"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      Delivery address (optional)
                    </label>
                    <input
                      className={inputClass}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Your delivery address"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      Allergens (comma separated)
                    </label>
                    <input
                      className={inputClass}
                      value={allergens}
                      onChange={(e) => setAllergens(e.target.value)}
                      placeholder="Peanuts, dairy"
                    />
                  </div>
                </>
              )}

              {error && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={buttonClass}
              >
                {loading
                  ? "Please wait..."
                  : screen === "login"
                    ? "Log in →"
                    : "Create account →"}
              </button>
            </form>

            <div className="my-6">
              <div className="mb-4 flex items-center gap-3 text-xs text-gray-500">
                <span className="h-px flex-1 bg-white/10" />
                OR CONTINUE WITH GOOGLE
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <GoogleSignInButton onCredential={handleGoogleCredential} onError={setError} />
            </div>

            <p className="mt-6 text-center text-sm text-gray-400">
              {screen === "login"
                ? "New to Twiggy?"
                : "Already have an account?"}{" "}
              <button
                onClick={() => {
                  setError("");
                  setScreen(screen === "login" ? "signup" : "login");
                }}
                className="font-semibold text-[#b5df87]"
              >
                {screen === "login" ? "Create account" : "Log in"}
              </button>
            </p>

            <button
              onClick={() => {
                setError("");
                setScreen("home");
              }}
              className="mt-5 w-full text-sm text-gray-500 hover:text-white"
            >
              ← Back home
            </button>

            <button
              onClick={startDemo}
              disabled={loading}
              className="mt-5 w-full rounded-xl border border-green-500/30 p-3 text-sm text-[#b5df87] hover:bg-green-500/10"
            >
              {loading ? "Starting..." : "Try demo without an account"}
            </button>
          </div>
        </section>
      )}

      {screen === "app" && (
        <>
        <section className="mx-auto grid max-w-7xl gap-6 p-5 lg:grid-cols-[1fr_330px]">
          <div className="rounded-3xl border border-white/10 bg-[#192319] p-6">
            <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-5">
              <div>
                <h2 className="text-2xl font-bold">Chat with Twiggy 🌿</h2>
                <p className="mt-1 text-sm text-green-400">
                  Your AI food assistant is ready.
                </p>
              </div>
              <button
                onClick={logout}
                className="rounded-lg border border-white/20 px-3 py-2 text-sm"
              >
                Exit
              </button>
            </div>

            <div className="mb-5 flex min-h-[400px] flex-col gap-4">
              {messages.length === 0 && (
                <div className="my-auto text-center">
                  <div className="mb-4 text-6xl">🥗</div>
                  <h3 className="text-2xl font-bold">
                    What would you like to eat?
                  </h3>
                  <p className="mt-3 text-gray-400">
                    Ask me to discover restaurants, explore menus, and build
                    your food cart.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {[
                      "Find vegetarian restaurants in Bengaluru under ₹500",
                      "Show me popular dishes",
                      "Find Jain food",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => setMessage(prompt)}
                        className="rounded-full border border-white/15 px-4 py-2 text-sm hover:border-green-400"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((item, index) => (
                <div
                  key={index}
                  className={`max-w-[90%] whitespace-pre-wrap rounded-2xl p-4 text-sm ${
                    item.role === "user"
                      ? "ml-auto bg-green-700"
                      : "mr-auto border border-white/10 bg-[#253125]"
                  }`}
                >
                  <p className="mb-2 text-xs font-bold opacity-70">
                    {item.role === "user" ? "You" : "Twiggy Genie"}
                  </p>
                  <p>{item.content}</p>
                  {item.role === "assistant" && (
                    <button
                      type="button"
                      onClick={() => speakReply(item.content)}
                      className="mt-3 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#b5df87] hover:bg-white/5"
                      title="Read Twiggy's reply aloud"
                    >
                      🔊 Read aloud
                    </button>
                  )}
                </div>
              ))}

              {loading && (
                <p className="text-sm text-green-400">
                  Twiggy is thinking...
                </p>
              )}
            </div>

            {error && (
              <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <select
                value={voiceLanguage}
                onChange={(e) => setVoiceLanguage(e.target.value)}
                aria-label="Voice language"
                className="rounded-xl border border-white/10 bg-[#101710] px-2 text-sm text-white outline-none focus:border-green-500"
              >
                <option value="en-IN">English</option>
                <option value="hi-IN">हिन्दी</option>
              </select>
              <button
                type="button"
                onClick={startVoiceInput}
                disabled={loading}
                className={`rounded-xl border px-4 font-semibold disabled:opacity-50 ${voiceListening ? "border-red-400 bg-red-500/15 text-red-300" : "border-white/15 text-[#b5df87] hover:bg-white/5"}`}
                title={voiceListening ? "Stop voice input" : "Speak your food request"}
                aria-label={voiceListening ? "Stop voice input" : "Start voice input"}
              >
                {voiceListening ? "■ Stop" : "🎙️ Voice"}
              </button>
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendMessage();
                }}
                placeholder="Ask Twiggy to find food..."
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#101710] p-4 outline-none focus:border-green-500"
              />
              <button
                onClick={sendMessage}
                disabled={loading || !message.trim()}
                className="rounded-xl bg-[#a5d66d] px-6 font-bold text-black disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
          <aside className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#192319] p-5">
              <h3 className="mb-3 font-bold">🛒 Live Cart</h3>
              {!cart ? (
                <p className="text-sm text-gray-400">
                  Your cart will appear here after adding dishes.
                </p>
              ) : (
                <pre className="overflow-auto whitespace-pre-wrap text-xs text-gray-300">
                  {JSON.stringify(cart, null, 2)}
                </pre>
              )}

              <button
                onClick={refreshCart}
                className="mt-4 w-full rounded-lg border border-white/10 p-2 text-sm"
              >
                Refresh cart
              </button>
            </div>

            {pendingApproval && (
              <div className="rounded-2xl border border-amber-400/40 bg-[#252318] p-5">
                <h3 className="mb-2 font-bold text-amber-200">🔐 Confirm your order</h3>
                <p className="text-sm text-gray-300">{pendingApproval.restaurant || "Restaurant"}</p>
                <p className="mt-1 text-2xl font-bold text-white">₹{pendingApproval.total}</p>
                <p className="mt-2 text-xs text-gray-400">Review the cart and delivery details in the chat before approving. This approval is tied to this exact cart preview and expires in five minutes.</p>
                <div className="mt-3 rounded-lg bg-black/20 p-3 text-xs text-gray-300">
                  <p>Standard approval: {pendingApproval.standard_approved ? "Recorded" : "Required"}</p>
                  {Number(pendingApproval.total) > 2000 && <p className="mt-1">High-value approval: {pendingApproval.high_value_approved ? "Recorded" : "Required (separate action)"}</p>}
                </div>
                {!pendingApproval.standard_approved && <button disabled={approvalBusy} onClick={() => submitOrderApproval("standard")} className="mt-3 w-full rounded-lg bg-[#a5d66d] p-3 font-bold text-[#14200e] disabled:opacity-50">{approvalBusy ? "Recording approval..." : "Approve this order"}</button>}
                {pendingApproval.standard_approved && Number(pendingApproval.total) > 2000 && !pendingApproval.high_value_approved && <button disabled={approvalBusy} onClick={() => submitOrderApproval("high_value")} className="mt-3 w-full rounded-lg bg-amber-300 p-3 font-bold text-black disabled:opacity-50">{approvalBusy ? "Recording approval..." : "Confirm high-value order separately"}</button>}
                {pendingApproval.ready_to_place && <p className="mt-3 rounded-lg bg-green-500/10 p-3 text-sm text-green-300">Approvals recorded. Return to chat and tell Twiggy: "Place my approved order."</p>}
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-[#192319] p-5">
              <h3 className="mb-3 font-bold">⚙️ MCP Tool Activity</h3>
              {tools.length === 0 ? (
                <p className="text-sm text-gray-400">
                  Tool calls will appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  {tools.map((tool, index) => (
                    <p
                      key={index}
                      className="rounded-lg bg-[#101710] p-3 text-xs text-green-300"
                    >
                      {typeof tool === "string"
                        ? tool
                        : JSON.stringify(tool)}
                    </p>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#192319] p-5">
              <h3 className="mb-2 font-bold">🛡️ Safe Ordering</h3>
              <p className="text-sm leading-6 text-gray-400">
                Dietary preferences, allergen restrictions, and order
                confirmations are handled by the backend.
              </p>
            </div>
          </aside>
        </section>

        {foodItems.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[#a5d66d]">Explore the menu</p>
                <h2 className="mt-1 text-2xl font-bold text-white">Dishes found by Twiggy</h2>
                <p className="mt-1 text-sm text-gray-400">All dishes returned by your restaurant and menu search.</p>
              </div>
              <span className="rounded-full border border-white/10 px-3 py-1 text-sm text-gray-300">{foodItems.length} dishes</span>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {foodItems.map((item) => (
                <article key={item.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#192319] transition hover:-translate-y-1 hover:border-green-500/40">
                  <div className="relative h-48 bg-[#253125]">
                    <div className="absolute inset-0 flex items-center justify-center text-5xl">🍽️</div>
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(event) => event.currentTarget.remove()}
                        className="relative z-10 h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold text-white">{item.name}</h3>
                    <p className="mt-1 text-sm text-gray-400">{item.restaurant}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-bold text-[#b5df87]">₹{item.price}</span>
                      {item.rating ? <span className="text-sm text-yellow-400">★ {item.rating.toFixed(1)}</span> : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        </>
      )}

      <footer className="border-t border-white/10 px-6 py-6 text-center text-xs text-gray-500">
        🌿 Twiggy Genie · AI Food Ordering · Powered by Gemini + MCP
      </footer>
    </main>
  );
}
