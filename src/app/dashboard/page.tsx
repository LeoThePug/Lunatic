"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  // ✅ run hook unconditionally
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="p-10 text-green-400">
        Loading...
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="p-10 max-w-3xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-8">
        Dashboard
      </h1>

      <Link
        href="/dashboard/library"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          My Music Library
        </h2>
        <p className="text-green-300">
          Browse and manage all your uploaded tracks.
        </p>
      </Link>

      <Link
        href="/dashboard/upload"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          Upload New Music
        </h2>
        <p className="text-green-300">
          Upload royalty-free tracks to your library.
        </p>
      </Link>

      <Link
        href="/library"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          Public Music Library
        </h2>
        <p className="text-green-300">
          Browse all available tracks from all users.
        </p>
      </Link>

      <Link
        href="/dashboard/ai-assistant"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          AI Content Assistant
        </h2>
        <p className="text-green-300">
          Generate video titles, captions, and summaries with AI.
        </p>
      </Link>

      <Link
        href="/dashboard/collections"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          My Collections
        </h2>
        <p className="text-green-300">
          Curate and share playlists and packs of music.
        </p>
      </Link>

      <Link
        href="/dashboard/analytics"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          Analytics & Stats
        </h2>
        <p className="text-green-300">
          See your downloads and track popularity.
        </p>
      </Link>

      <Link
        href="/dashboard/billing"
        className="block border border-gray-600 rounded p-4 mb-4 hover:bg-gray-800"
      >
        <h2 className="text-green-400 text-xl mb-2">
          Billing & Subscription
        </h2>
        <p className="text-green-300">
          Manage your account and subscriptions.
        </p>
      </Link>
    </div>
  );
}
