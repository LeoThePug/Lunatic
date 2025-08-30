"use client";

import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { storage, db } from "@/lib/firebase";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

export default function UploadPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // ✅ Always run hooks unconditionally
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const genreList = [
    "Hip-Hop",
    "Trap",
    "Lofi",
    "Electronic",
    "Synthwave",
    "Jazz",
    "Classical",
    "Acoustic",
    "Rock",
    "Funk",
    "House",
    "R&B",
    "Latin",
    "Soul",
    "Pop",
  ];

  const moodList = [
    "Chill",
    "Dark",
    "Energetic",
    "Epic",
    "Happy",
    "Sad",
    "Calm",
    "Intense",
    "Uplifting",
    "Relaxing",
    "Aggressive",
    "Melancholic",
    "Groovy",
    "Focused",
  ];

  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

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

  const handleUpload = async () => {
    if (!file) {
      setMessage("Please select a file to upload.");
      return;
    }

    if (selectedGenres.length === 0 || selectedMoods.length === 0) {
      setMessage("Please select at least one genre and one mood.");
      return;
    }

    try {
      setUploading(true);
      setMessage("");
      setProgress(0);

      const fileName = `${Date.now()}_${file.name}`;
      const storageRef = ref(storage, `music/${fileName}`);

      const uploadTask = uploadBytesResumable(storageRef, file);

      uploadTask.on(
        "state_changed",
        (snapshot) => {
          const prog =
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setProgress(prog);
        },
        (error) => {
          console.error(error);
          setMessage("Upload failed.");
          setUploading(false);
        },
        async () => {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);

          await addDoc(collection(db, "tracks"), {
            title,
            genre: selectedGenres,
            mood: selectedMoods,
            filePath: downloadURL,
            createdAt: serverTimestamp(),
          });

          setMessage("Upload successful!");
          setTitle("");
          setSelectedGenres([]);
          setSelectedMoods([]);
          setFile(null);
          setProgress(0);
          setUploading(false);
        }
      );
    } catch (error: any) {
      console.error(error);
      setMessage(error.message || "Upload failed.");
      setUploading(false);
    }
  };

  if (authLoading) {
    return <p className="text-green-400 p-10">Loading...</p>;
  }

  return user ? (
    <div className="p-10 max-w-xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-8">
        Upload New Music
      </h1>

      <input
        className="border border-gray-300 p-2 w-full mb-3"
        type="text"
        placeholder="Track Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <p className="text-green-400 mb-2">Select Genres:</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {genreList.map((genre) => (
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

      <p className="text-green-400 mb-2">Select Moods:</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {moodList.map((mood) => (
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

      <input
        type="file"
        className="border border-gray-300 p-2 w-full mb-3"
        accept=".mp3,.wav"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
          }
        }}
      />

      <button
        className="bg-green-600 text-white px-4 py-2 w-full disabled:opacity-50"
        onClick={handleUpload}
        disabled={uploading}
      >
        {uploading ? "Uploading..." : "Upload"}
      </button>

      {uploading && (
        <div className="w-full bg-gray-700 rounded-full h-4 mt-4">
          <div
            className="bg-green-500 h-4 rounded-full transition-all duration-300 ease-in-out"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
      )}

      {message && (
        <p className="mt-4 text-green-400">{message}</p>
      )}
    </div>
  ) : (
    <p className="text-green-400 p-10">Redirecting...</p>
  );
}
