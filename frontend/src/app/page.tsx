
"use client";

import { useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Message = {
  role: "user" | "assistant";
  content: string;
};

type ToolCall = {
  name?: string;
  tool?: string;
  result?: string;
};

export default function Home() {
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState("500");
  const [allergens, setAllergens] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [tools, setTools] = useState<ToolCall[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const savedToken = localStorage.getItem("twiggy_token");
    if (savedToken) setToken(savedToken);
  }, []);

  async function createProfile() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/eval/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          diet,
          budget: Number(budget),
          allergens: allergens
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Profile creation failed");
      }

      localStorage.setItem("twiggy_token", data.token);
      setToken(data.token);
    } catch (err: any) {
      setError(err.message || "Could not connect to backend");
    } finally {
      setLoading(false);
    }
  }

  async function refreshCart() {
    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        setCart(await response.json());
      }
    } catch {
      // Cart refresh can be retried on the next action.
    }
  }

  async function sendMessage() {
    if (!message.trim() || loading || !token) return;

    const userMessage = message.trim();
    setMessage("");
    setError("");

    const updatedMessages: Message[] = [
      ...messages,
      { role: "user", content: userMessage },
    ];

    setMessages(updatedMessages);
    setLoading(true);
    setTools([]);

    try {
      const response = await fetch(`${API_URL}/api/genie/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: userMessage,
          history: messages,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Chat request failed");
      }

      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: data.response || "I couldn't generate a response.",
        },
      ]);

      setTools(data.tool_calls || []);
      await refreshCart();
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function resetProfile() {
    localStorage.removeItem("twiggy_token");
    setToken("");
    setMessages([]);
    setCart(null);
    setTools([]);
  }

  return (
    <main className="min-h-screen bg-[#101410] text-white">
      <header className="border-b border-white/10 px-6 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              🌿 Twiggy Genie
            </h1>
            <p className="mt-1 text-sm text-gray-400">
              Your AI-powered food ordering assistant
            </p>
          </div>
          <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs text-green-400">
            MCP Powered
          </span>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 p-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-white/10 bg-[#181e18] p-5">
          {!token ? (
            <div className="mx-auto max-w-lg py-8">
              <h2 className="text-2xl font-semibold">
                Set up your food profile
              </h2>
              <p className="mb-6 mt-2 text-sm text-gray-400">
                Tell Twiggy your preferences before ordering.
              </p>

              <label className="mb-2 block text-sm">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mb-4 w-full rounded-xl border border-white/10 bg-[#101410] p-3"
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

              <label className="mb-2 block text-sm">Food preference</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
                className="mb-4 w-full rounded-xl border border-white/10 bg-[#101410] p-3"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-vegetarian</option>
              </select>

              <label className="mb-2 block text-sm">
                Default budget (₹)
              </label>
              <input
                type="number"
                min="1"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mb-4 w-full rounded-xl border border-white/10 bg-[#101410] p-3"
              />

              <label className="mb-2 block text-sm">
                Allergens (comma separated)
              </label>
              <input
                value={allergens}
                onChange={(e) => setAllergens(e.target.value)}
                placeholder="peanuts, dairy"
                className="mb-6 w-full rounded-xl border border-white/10 bg-[#101410] p-3"
              />

              <button
                onClick={createProfile}
                disabled={loading}
                className="w-full rounded-xl bg-green-500 p-3 font-semibold text-black hover:bg-green-400 disabled:opacity-50"
              >
                {loading ? "Creating profile..." : "Start with Twiggy"}
              </button>
            </div>
          ) : (
            <>
              <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <h2 className="font-semibold">Chat with Twiggy</h2>
                  <p className="text-xs text-green-400">
                    Profile connected · {city}
                  </p>
                </div>
                <button
                  onClick={resetProfile}
                  className="text-xs text-gray-400 hover:text-white"
                >
                  Reset profile
                </button>
              </div>

              <div className="mb-5 flex min-h-[400px] flex-col gap-4">
                {messages.length === 0 && (
                  <div className="my-auto text-center">
                    <div className="mb-3 text-5xl">🥗</div>
                    <h3 className="text-xl font-semibold">
                      What would you like to eat?
                    </h3>
                    <p className="mt-2 text-sm text-gray-400">
                      Try: Find vegetarian restaurants near me.
                    </p>
                  </div>
                )}

                {messages.map((item, index) => (
                  <div
                    key={index}
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl p-4 text-sm ${
                      item.role === "user"
                        ? "ml-auto bg-green-600 text-white"
                        : "mr-auto border border-white/10 bg-[#222a22]"
                    }`}
                  >
                    <p className="mb-1 text-xs font-semibold opacity-70">
                      {item.role === "user" ? "You" : "Twiggy Genie"}
                    </p>
                    {item.content}
                  </div>
                ))}

                {loading && (
                  <div className="mr-auto rounded-xl bg-[#222a22] p-4 text-sm text-green-400">
                    Twiggy is thinking...
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendMessage();
                  }}
                  placeholder="Ask Twiggy to find food..."
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#101410] p-3 text-sm outline-none focus:border-green-500"
                />
                <button
                  onClick={sendMessage}
                  disabled={loading || !message.trim()}
                  className="rounded-xl bg-green-500 px-5 font-semibold text-black hover:bg-green-400 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </>
          )}

          {error && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {error}
            </p>
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#181e18] p-5">
            <h3 className="mb-3 font-semibold">🛒 Live Cart</h3>
            {!cart ? (
              <p className="text-sm text-gray-400">
                Your cart will appear here after adding dishes.
              </p>
            ) : (
              <pre className="overflow-auto whitespace-pre-wrap text-xs text-gray-300">
                {JSON.stringify(cart, null, 2)}
              </pre>
            )}
            {token && (
              <button
                onClick={refreshCart}
                className="mt-4 w-full rounded-lg border border-white/10 p-2 text-sm hover:bg-white/5"
              >
                Refresh cart
              </button>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#181e18] p-5">
            <h3 className="mb-3 font-semibold">⚙️ Tool Activity</h3>
            {tools.length === 0 ? (
              <p className="text-sm text-gray-400">
                Tool calls will appear here when Twiggy uses MCP.
              </p>
            ) : (
              <div className="space-y-2">
                {tools.map((tool, index) => (
                  <div
                    key={index}
                    className="rounded-lg bg-[#101410] p-3 text-xs text-green-300"
                  >
                    {tool.name || tool.tool || "MCP tool"}
                    {tool.result && (
                      <p className="mt-1 text-gray-400">{tool.result}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#181e18] p-5">
            <h3 className="mb-2 font-semibold">🛡️ Safe Ordering</h3>
            <p className="text-sm leading-6 text-gray-400">
              Dietary preferences, allergen restrictions, and order
              confirmations are handled by the backend.
            </p>
          </section>
        </aside>
      </div>

      <footer className="border-t border-white/10 px-6 py-5 text-center text-xs text-gray-500">
        Twiggy Genie · AI Food Ordering · Powered by MCP
      </footer>
    </main>
  );
}
