"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  getDocs,
  deleteDoc,
  doc,
} from "firebase/firestore";

const examplePrompts = [
  "Suggest hashtags for a chill lofi track.",
  "Write an Instagram caption for a moody synthwave song.",
  "Summarize this track in one sentence.",
  "Suggest playlist names for dark cinematic music.",
];

// MoonLoader.tsx
function MoonLoader() {
  return (
    <svg
      className="w-12 h-12 animate-spin text-green-400"
      viewBox="0 0 50 50"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="neonGradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00ff99" />
          <stop offset="100%" stopColor="#00ccff" />
        </linearGradient>
      </defs>
      <path
        fill="none"
        stroke="url(#neonGradient)"
        strokeWidth="4"
        d="M25,5
          A20,20 0 1,1 5,25
          Q25,45 45,25
          A20,20 0 1,1 25,5
          Z"
      />
    </svg>
  );
}


function AIResultCard({
  result,
  onCopy,
  onSave,
  isSaved,
}: {
  result: string;
  onCopy: () => void;
  onSave: () => void;
  isSaved: boolean;
}) {
  const hashtags = result
    .split(/\s+/)
    .filter((word) => word.startsWith("#"));

  const hasHashtags = hashtags.length > 0;

  return (
    <div className="mt-6 p-4 bg-gray-800 border border-green-700 rounded text-green-300">
      {hasHashtags && (
        <div className="flex flex-wrap gap-2 mb-4">
          {hashtags.map((tag) => (
            <span
              key={tag}
              className="bg-green-700 text-white px-2 py-1 rounded text-sm"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="prose prose-invert max-w-none text-green-300">
        <ReactMarkdown>{result}</ReactMarkdown>
      </div>


      <div className="mt-4 flex gap-2">
        <button
          onClick={onCopy}
          className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm"
        >
          Copy
        </button>
        <button
          onClick={onSave}
          className={`${
            isSaved
              ? "bg-gray-600 cursor-not-allowed"
              : "bg-green-600 hover:bg-green-700"
          } text-white px-3 py-1 rounded text-sm`}
          disabled={isSaved}
        >
          {isSaved ? "Saved" : "Save"}
        </button>
      </div>
    </div>
  );
}

export default function AIAssistantPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<"assistant" | "history">("assistant");

  const [task, setTask] = useState("custom");
  const [input, setInput] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [maxWords, setMaxWords] = useState("");
  const [savedResults, setSavedResults] = useState<any[]>([]);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (user) {
      fetchSavedResults();
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="flex justify-center p-10">
        <MoonLoader />
      </div>
    );
  }

  if (!user) {
    return null;
  }

    const buildPrompt = () => {
    let prompt = "";

    switch (task) {
      case "title":
        prompt = `Suggest a catchy song title for: ${input}`;
        break;
      case "albumName":
        prompt = `Suggest an album name for: ${input}`;
        break;
      case "artistBio":
        prompt = `Write a short artist bio for: ${input}`;
        break;
      case "tiktokCaption":
        prompt = `Write a TikTok caption for: ${input}. Keep it under 30 words.`;
        break;
      case "instagramCaption":
        prompt = `Write an Instagram caption for: ${input}. Keep it under 30 words.`;
        break;
      case "youtubeDescription":
        prompt = `Write a YouTube video description for: ${input}.`;
        break;
      case "callToAction":
        prompt = `Write a call to action for: ${input}.`;
        break;
      case "keywords":
        prompt = `Suggest keywords or hashtags for: ${input}.`;
        break;
      case "seoDescription":
        prompt = `Write an SEO-friendly description for: ${input}.`;
        break;
      case "suggestGenre":
        prompt = `Suggest a genre for: ${input}.`;
        break;
      case "trackMood":
        prompt = `Describe the mood and vibe of: ${input}.`;
        break;
      case "trackSummary":
        prompt = `Summarize this track in one sentence: ${input}.`;
        break;
      case "storyBehindTrack":
        prompt = `Write a story behind the track: ${input}.`;
        break;
      case "pressRelease":
        prompt = `Write a short press release for: ${input}.`;
        break;
      case "newsletterBlurb":
        prompt = `Write a newsletter paragraph about: ${input}.`;
        break;
      case "spotifyPitch":
        prompt = `Write a Spotify editorial pitch for: ${input}.`;
        break;
      case "writeLyrics":
        prompt = `Write lyrics for: ${input}.`;
        break;
      case "improveLyrics":
        prompt = `Improve these lyrics: ${input}.`;
        break;
      case "suggestRhymes":
        prompt = `Suggest rhymes for the word: ${input}.`;
        break;
      case "translateTitle":
        prompt = `Translate this song title to Spanish: ${input}.`;
        break;
      case "videoConcept":
        prompt = `Suggest a concept for a music video about: ${input}.`;
        break;
      case "playlistNames":
        prompt = `Suggest playlist names for: ${input}.`;
        break;
      case "merchSlogans":
        prompt = `Suggest merchandise slogans for: ${input}.`;
        break;
      default:
        prompt = input;
    }

    if (maxWords) {
      prompt += ` Limit your answer to ${maxWords} words.`;
    }

    return prompt;
  };

  const handleAsk = async () => {
    try {
      setLoading(true);
      setResult("");
      setError("");
      setIsSaved(false);

      const prompt = buildPrompt();

      const res = await fetch("/api/ai-content", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "API error");
      }

      const cleaned = data.result?.replace(/^"|"$/g, "").trim();
      setResult(cleaned || "No answer.");
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Unknown error.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(result);
  };

  const handleSave = async () => {
    if (!user || !result) return;

    try {
      await addDoc(
        collection(db, "users", user.uid, "aiResults"),
        {
          prompt: buildPrompt(),
          result,
          task,
          createdAt: serverTimestamp(),
        }
      );
      setIsSaved(true);
      fetchSavedResults();
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSavedResults = async () => {
    if (!user) return;

    const q = query(
      collection(db, "users", user.uid, "aiResults"),
      orderBy("createdAt", "desc")
    );

    const snapshot = await getDocs(q);
    const docs = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    setSavedResults(docs);
  };

  const handleDelete = async (docId: string) => {
    if (!user) return;

    await deleteDoc(
      doc(db, "users", user.uid, "aiResults", docId)
    );
    fetchSavedResults();
  };

    return (
    <div className="relative max-w-5xl mx-auto p-10">
      {/* Tab Navigation */}
      <div className="flex justify-end mb-6">
        <div className="flex gap-4">
          <button
            onClick={() => setTab("assistant")}
            className={`px-4 py-2 rounded ${
              tab === "assistant"
                ? "bg-green-600 text-white"
                : "bg-gray-700 text-green-400 hover:bg-gray-600"
            }`}
          >
            ✨ AI Assistant
          </button>
          <button
            onClick={() => setTab("history")}
            className={`px-4 py-2 rounded ${
              tab === "history"
                ? "bg-green-600 text-white"
                : "bg-gray-700 text-green-400 hover:bg-gray-600"
            }`}
          >
            📚 Saved History
          </button>
        </div>
      </div>

      {/* Sliding Panels */}
      <AnimatePresence mode="wait">
        {tab === "assistant" && (
          <motion.div
            key="assistant"
            initial={{ x: 300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -300, opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <label className="text-green-400 block mb-2">
              Select a task:
            </label>
            <select
              value={task}
              onChange={(e) => setTask(e.target.value)}
              className="mb-4 bg-gray-900 text-green-400 border border-green-500 p-2 rounded w-full"
            >
              <option value="custom">Custom Prompt</option>
              <option value="title">Generate Song Title</option>
              <option value="albumName">Generate Album Name</option>
              <option value="artistBio">Write Artist Bio</option>
              <option value="tiktokCaption">TikTok Caption</option>
              <option value="instagramCaption">Instagram Caption</option>
              <option value="youtubeDescription">YouTube Description</option>
              <option value="callToAction">Call to Action</option>
              <option value="keywords">Suggest Keywords / Hashtags</option>
              <option value="seoDescription">SEO Description</option>
              <option value="suggestGenre">Suggest Genre</option>
              <option value="trackMood">Analyze Track Mood</option>
              <option value="trackSummary">Summarize Track</option>
              <option value="storyBehindTrack">Story Behind Track</option>
              <option value="pressRelease">Press Release</option>
              <option value="newsletterBlurb">Newsletter Blurb</option>
              <option value="spotifyPitch">Spotify Pitch</option>
              <option value="writeLyrics">Write Lyrics</option>
              <option value="improveLyrics">Improve Lyrics</option>
              <option value="suggestRhymes">Suggest Rhymes</option>
              <option value="translateTitle">Translate Title</option>
              <option value="videoConcept">Music Video Concept</option>
              <option value="playlistNames">Suggest Playlist Names</option>
              <option value="merchSlogans">Merchandise Slogans</option>
            </select>

            <label className="text-green-400 block mb-2">
              Max words (optional):
            </label>
            <input
              type="number"
              value={maxWords}
              onChange={(e) => setMaxWords(e.target.value)}
              className="mb-4 bg-gray-900 text-green-400 border border-green-500 p-2 rounded w-full"
              placeholder="e.g. 30"
            />

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full p-3 mb-4 border border-gray-300 rounded bg-gray-900 text-green-400"
              rows={5}
              placeholder={
                task === "custom"
                  ? "Ask the AI anything about your music..."
                  : "Describe your track, vibe, genre, lyrics, etc..."
              }
            ></textarea>

            {input.trim() === "" && (
              <div className="mb-4 text-green-400 text-sm">
                Need ideas? Try:
                <ul className="list-disc ml-5">
                  {examplePrompts.map((ex) => (
                    <li
                      key={ex}
                      className="cursor-pointer hover:text-green-200"
                      onClick={() => setInput(ex)}
                    >
                      {ex}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              onClick={handleAsk}
              disabled={loading || !input.trim()}
              className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-50"
            >
              {loading ? <MoonLoader /> : "Ask AI"}
            </button>

            {error && (
              <p className="mt-6 text-red-400">{error}</p>
            )}

            {result && (
              <AIResultCard
                result={result}
                onCopy={handleCopy}
                onSave={handleSave}
                isSaved={isSaved}
              />
            )}
          </motion.div>
        )}

        {tab === "history" && (
          <motion.div
            key="history"
            initial={{ x: -300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 300, opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <h2 className="text-green-500 text-2xl mb-4">
              Saved Results
            </h2>

            {savedResults.length === 0 && (
              <p className="text-green-300">
                No saved results yet.
              </p>
            )}

            {savedResults.map((item) => (
              <div
                key={item.id}
                className="mb-6 p-4 border border-green-700 rounded bg-gray-800 text-green-300"
              >
                <p className="mb-2 text-sm text-green-400">
                  Task: {item.task} <br />
                  Date:{" "}
                  {item.createdAt?.toDate
                    ? item.createdAt.toDate().toLocaleDateString()
                    : "Unknown"}
                </p>

                <div className="prose prose-invert max-w-none text-green-300">
                  <ReactMarkdown>{item.result}</ReactMarkdown>
                </div>


                <div className="mt-2 flex gap-2">
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(item.result)
                    }
                    className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm"
                  >
                    Copy
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700 text-sm"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
