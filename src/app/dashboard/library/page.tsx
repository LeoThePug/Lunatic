"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import Link from "next/link";

interface Track {
  id: string;
  title: string;
  genre: string;
  mood: string;
  filePath: string;
  createdAt: any;
}

export default function LibraryPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTracks = async () => {
      try {
        const q = query(
          collection(db, "tracks"),
          orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        const fetchedTracks: Track[] = [];

        querySnapshot.forEach((doc) => {
          const data = doc.data();
          fetchedTracks.push({
            id: doc.id,
            title: data.title,
            genre: data.genre,
            mood: data.mood,
            filePath: data.filePath,
            createdAt: data.createdAt,
          });
        });

        setTracks(fetchedTracks);
      } catch (error) {
        console.error("Error fetching tracks:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTracks();
  }, []);

  const handleDownload = async (fileUrl: string, filename: string) => {
    try {
      console.log("Calling API download route...");
      const res = await fetch(`/api/download?url=${encodeURIComponent(fileUrl)}&filename=${encodeURIComponent(filename)}`);

      if (!res.ok) {
        throw new Error("Download failed!");
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();

      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);

      console.log("Download complete!");
    } catch (err) {
      console.error(err);
      alert("Download failed. See console for details.");
    }
  };

  return (
    <div className="p-10 max-w-4xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-8">
        My Music Library
      </h1>

      {loading && <p className="text-green-400">Loading...</p>}

      {!loading && tracks.length === 0 && (
        <p className="text-green-400">
          No tracks uploaded yet.{" "}
          <Link href="/dashboard/upload" className="underline text-green-500">
            Upload one now!
          </Link>
        </p>
      )}

      <div className="grid gap-6">
        {tracks.map((track) => (
          <div
            key={track.id}
            className="border border-gray-600 rounded p-4"
          >
            <h2 className="text-green-400 text-xl mb-2">
              {track.title}
            </h2>
            <p className="text-green-300 mb-2">
              {track.genre} · {track.mood}
            </p>
            <p className="text-green-300 mb-4">
              Uploaded:{" "}
              {track.createdAt?.toDate
                ? track.createdAt.toDate().toLocaleDateString()
                : "Unknown date"}
            </p>
            <audio
              controls
              src={track.filePath}
              className="w-full mb-4"
            ></audio>
            <button
              onClick={() => handleDownload(track.filePath, `${track.title}.mp3`)}
              className="bg-green-600 text-white px-4 py-2 inline-block rounded hover:bg-green-700"
            >
              Download Track
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
