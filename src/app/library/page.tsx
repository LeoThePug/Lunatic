"use client";

import { useEffect, useState, useRef } from "react";
import {
  collection,
  getDocs,
  orderBy,
  query,
  limit,
  startAfter,
  DocumentSnapshot,
  doc,
  updateDoc,
  increment,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";

interface Track {
  id: string;
  title: string;
  genre: string[];
  mood: string[];
  filePath: string;
  createdAt: any;
  playCount?: number;
  downloadCount?: number;
}

export default function PublicLibraryPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [sortOption, setSortOption] = useState("newest");

  const [currentAudioId, setCurrentAudioId] = useState<string | null>(null);
  const [activeAudioBlobUrl, setActiveAudioBlobUrl] = useState<string | null>(null);
  const audioRefs = useRef<{ [trackId: string]: HTMLAudioElement | null }>({});
  const blobUrls = useRef<{ [trackId: string]: string }>({});

  const genreList = [
    "Hip-Hop", "Trap", "Lofi", "Electronic", "Synthwave",
    "Jazz", "Classical", "Acoustic", "Rock", "Funk",
    "House", "R&B", "Latin", "Soul", "Pop"
  ];

  const moodList = [
    "Chill", "Dark", "Energetic", "Epic", "Happy", "Sad",
    "Calm", "Intense", "Uplifting", "Relaxing", "Aggressive",
    "Melancholic", "Groovy", "Focused"
  ];

  const PAGE_SIZE = 10;

  const fetchTracks = async () => {
    setLoading(true);

    try {
      let q;

      if (lastDoc) {
        q = query(
          collection(db, "tracks"),
          orderBy("createdAt", "desc"),
          startAfter(lastDoc),
          limit(PAGE_SIZE)
        );
      } else {
        q = query(
          collection(db, "tracks"),
          orderBy("createdAt", "desc"),
          limit(PAGE_SIZE)
        );
      }

      const querySnapshot = await getDocs(q);
      const fetchedTracks: Track[] = [];

      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedTracks.push({
          id: docSnap.id,
          title: data.title,
          genre: Array.isArray(data.genre) ? data.genre : [],
          mood: Array.isArray(data.mood) ? data.mood : [],
          filePath: data.filePath,
          createdAt: data.createdAt,
          playCount: data.playCount || 0,
          downloadCount: data.downloadCount || 0,
        });
      });

      if (querySnapshot.size < PAGE_SIZE) {
        setHasMore(false);
      }

      if (!querySnapshot.empty) {
        setLastDoc(querySnapshot.docs[querySnapshot.docs.length - 1]);
      }

      setTracks((prev) => {
        const combined = [...prev, ...fetchedTracks];
        const uniqueMap = new Map<string, Track>();
        combined.forEach((t) => {
          uniqueMap.set(t.id, t);
        });
        return Array.from(uniqueMap.values());
      });
    } catch (error) {
      console.error("Error fetching tracks:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchTracks();
    }
  }, [user]);

  const filteredTracks = tracks.filter((track) => {
    if (searchTerm.trim() !== "") {
      const searchLower = searchTerm.toLowerCase();
      if (
        !track.title.toLowerCase().includes(searchLower) &&
        !track.genre.some((g) => g.toLowerCase().includes(searchLower)) &&
        !track.mood.some((m) => m.toLowerCase().includes(searchLower))
      ) {
        return false;
      }
    }

    if (selectedGenres.length > 0) {
      if (!track.genre.some((g) => selectedGenres.includes(g))) {
        return false;
      }
    }

    if (selectedMoods.length > 0) {
      if (!track.mood.some((m) => selectedMoods.includes(m))) {
        return false;
      }
    }

    return true;
  });

  const uniqueTracks = Array.from(
    new Map(filteredTracks.map((t) => [t.id, t])).values()
  );

  const sortedTracks = [...uniqueTracks];

  if (sortOption === "newest") {
    sortedTracks.sort((a, b) =>
      (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
    );
  } else if (sortOption === "oldest") {
    sortedTracks.sort((a, b) =>
      (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0)
    );
  } else if (sortOption === "titleAZ") {
    sortedTracks.sort((a, b) =>
      a.title.localeCompare(b.title)
    );
  } else if (sortOption === "titleZA") {
    sortedTracks.sort((a, b) =>
      b.title.localeCompare(a.title)
    );
  }

  const incrementPlayCount = async (trackId: string) => {
    const trackRef = doc(db, "tracks", trackId);
    await updateDoc(trackRef, {
      playCount: increment(1),
    });

    setTracks((prev) =>
      prev.map((track) =>
        track.id === trackId
          ? { ...track, playCount: (track.playCount || 0) + 1 }
          : track
      )
    );
  };

  const fetchTrackAudio = async (track: Track): Promise<string | null> => {
    try {
      const res = await fetch(
        `/api/download?url=${encodeURIComponent(track.filePath)}&filename=${encodeURIComponent(track.title + ".mp3")}`
      );

      if (!res.ok) {
        throw new Error("Failed to fetch audio.");
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);

      blobUrls.current[track.id] = blobUrl;

      return blobUrl;
    } catch (e) {
      console.error(e);
      alert("Playback failed.");
      return null;
    }
  };

  const handlePlay = async (trackId: string, track: Track) => {
    await incrementPlayCount(trackId);

    if (currentAudioId && audioRefs.current[currentAudioId]) {
      audioRefs.current[currentAudioId]?.pause();
      audioRefs.current[currentAudioId]!.currentTime = 0;
    }

    let blobUrl: string | null = blobUrls.current[trackId] ?? null;

    if (!blobUrl) {
      blobUrl = await fetchTrackAudio(track);
    }

    if (typeof blobUrl === "string") {
      setActiveAudioBlobUrl(blobUrl);
      setCurrentAudioId(trackId);
    } else {
      console.error("Playback failed because blobUrl is missing.");
    }
  };

  const incrementDownloadCount = async (trackId: string) => {
    const trackRef = doc(db, "tracks", trackId);
    await updateDoc(trackRef, {
      downloadCount: increment(1),
    });

    setTracks((prev) =>
      prev.map((track) =>
        track.id === trackId
          ? { ...track, downloadCount: (track.downloadCount || 0) + 1 }
          : track
      )
    );
  };

  const handleDownload = async (trackId: string, fileUrl: string, filename: string) => {
    try {
      await incrementDownloadCount(trackId);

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

  const allGenresUsed = Array.from(
    new Set(tracks.flatMap((track) => track.genre))
  ).filter(Boolean);

  const uniqueGenres = allGenresUsed.length > 0
    ? allGenresUsed
    : genreList;

  const allMoodsUsed = Array.from(
    new Set(tracks.flatMap((track) => track.mood))
  ).filter(Boolean);

  const uniqueMoods = allMoodsUsed.length > 0
    ? allMoodsUsed
    : moodList;

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((g) => g !== genre)
        : [...prev, genre]
    );
  };

  const toggleMood = (mood: string) => {
    setSelectedMoods((prev) =>
      prev.includes(mood)
        ? prev.filter((m) => m !== mood)
        : [...prev, mood]
    );
  };

  const clearAllFilters = () => {
    setSelectedGenres([]);
    setSelectedMoods([]);
    setSearchTerm("");
  };

  if (authLoading) {
    return <p className="text-green-400 p-10">Loading auth...</p>;
  }

  return user ? (
    <div className="p-10 max-w-5xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-8">
        Public Music Library
      </h1>

      {/* Sort dropdown */}
      <div className="mb-4">
        <label className="text-green-400 mr-2">Sort by:</label>
        <select
          value={sortOption}
          onChange={(e) => setSortOption(e.target.value)}
          className="bg-gray-900 text-green-400 border border-green-500 px-3 py-2 rounded hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-500 transition-colors duration-200 ease-in-out"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="titleAZ">Title A–Z</option>
          <option value="titleZA">Title Z–A</option>
        </select>
      </div>

      {/* Search bar and clear filters */}
      <div className="flex flex-col md:flex-row gap-4 mb-4">
        <input
          type="text"
          placeholder="Search tracks..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border border-gray-300 p-2 rounded w-full md:w-1/2"
        />
        <button
          onClick={clearAllFilters}
          className="bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-600"
        >
          Clear All Filters
        </button>
      </div>

      {/* Genre filter buttons */}
      <div className="flex flex-wrap gap-2 mb-4">
        {uniqueGenres.map((genre) => (
          <button
            key={genre}
            onClick={() => toggleGenre(genre)}
            className={`border px-3 py-1 rounded ${
              selectedGenres.includes(genre)
                ? "bg-green-600 text-white border-green-700"
                : "border-green-500 text-green-400 hover:bg-green-800"
            }`}
          >
            {genre}
          </button>
        ))}
      </div>

      {/* Mood filter buttons */}
      <div className="flex flex-wrap gap-2 mb-8">
        {uniqueMoods.map((mood) => (
          <button
            key={mood}
            onClick={() => toggleMood(mood)}
            className={`border px-3 py-1 rounded ${
              selectedMoods.includes(mood)
                ? "bg-green-600 text-white border-green-700"
                : "border-green-500 text-green-400 hover:bg-green-800"
            }`}
          >
            {mood}
          </button>
        ))}
      </div>

      {loading && <p className="text-green-400">Loading...</p>}

      {!loading && sortedTracks.length === 0 && (
        <p className="text-green-400">No tracks found for your filters.</p>
      )}

      <div className="grid gap-6">
        {sortedTracks.map((track) => (
          <div
            key={track.id}
            className="border border-gray-600 rounded p-4"
          >
            <h2 className="text-green-400 text-xl mb-2">
              {track.title}
            </h2>
            <p className="text-green-300 mb-2">
              {track.genre.join(", ")} · {track.mood.join(", ")}
            </p>
            <p className="text-green-300 mb-2">
              🎧 Plays: {track.playCount || 0}
            </p>
            <p className="text-green-300 mb-4">
              ⬇ Downloads: {track.downloadCount || 0}
            </p>
            <p className="text-green-300 mb-4">
              Uploaded:{" "}
              {track.createdAt?.toDate
                ? track.createdAt.toDate().toLocaleDateString()
                : "Unknown date"}
            </p>
            <button
              onClick={() => handlePlay(track.id, track)}
              className="bg-green-600 text-white px-4 py-2 mb-2 rounded hover:bg-green-700"
            >
              ▶ Play Track
            </button>
            {currentAudioId === track.id && activeAudioBlobUrl && (
              <audio
                controls
                autoPlay
                src={activeAudioBlobUrl}
                className="w-full mb-4"
              ></audio>
            )}
            <button
              onClick={() =>
                handleDownload(track.id, track.filePath, `${track.title}.mp3`)
              }
              className="bg-green-600 text-white px-4 py-2 inline-block rounded hover:bg-green-700"
            >
              Download Track
            </button>
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="mt-8 text-center">
          <button
            onClick={fetchTracks}
            disabled={loading}
            className="bg-green-600 text-white px-6 py-3 rounded hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Load More Tracks"}
          </button>
        </div>
      )}
    </div>
  ) : (
    <p className="text-green-400 p-10">Redirecting...</p>
  );
}

