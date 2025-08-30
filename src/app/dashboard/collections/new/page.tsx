"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

export default function NewCollectionPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return <p className="p-10 text-green-300">Loading...</p>;
  }

  if (!user) {
    return null;
  }

  const handleGenreToggle = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((g) => g !== genre)
        : [...prev, genre]
    );
  };

  const handleMoodToggle = (mood: string) => {
    setSelectedMoods((prev) =>
      prev.includes(mood)
        ? prev.filter((m) => m !== mood)
        : [...prev, mood]
    );
  };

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

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setMessage("Collection name is required.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const slug = slugify(name);
      let coverURL = "";

      if (coverFile) {
        const storageRef = ref(
          storage,
          `collectionCovers/${user.uid}/${slug}_${coverFile.name}`
        );
        await uploadBytes(storageRef, coverFile);
        coverURL = await getDownloadURL(storageRef);
      }

      const docRef = doc(db, "collections", slug);

      const collectionData = {
        collectionId: slug,
        name,
        description,
        ownerUid: user.uid,
        coverURL,
        genre: selectedGenres,
        mood: selectedMoods,
        public: isPublic,
        trackIds: [],
        createdAt: serverTimestamp(),
      };

      await setDoc(docRef, collectionData);

      setMessage("Collection created successfully!");
      router.push(`/collections/${slug}`);
    } catch (error: any) {
      console.error(error);
      setMessage(error.message || "Error saving collection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-10 text-green-300">
      <h1 className="text-green-500 text-3xl mb-6">Create New Collection</h1>

      <input
        type="text"
        placeholder="Collection Name"
        className="border border-green-500 p-2 w-full mb-4 bg-gray-800 text-green-300"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <textarea
        placeholder="Description"
        className="border border-green-500 p-2 w-full mb-4 bg-gray-800 text-green-300"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <p className="text-green-400 mb-2">Select Genres:</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {genreList.map((genre) => (
          <button
            key={genre}
            onClick={() => handleGenreToggle(genre)}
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
            onClick={() => handleMoodToggle(mood)}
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

      <p className="text-green-400 mb-2">Cover Image:</p>
      {coverPreview && (
        <img
          src={coverPreview}
          alt="Cover Preview"
          className="w-48 h-48 object-cover rounded mb-4 border border-green-500"
        />
      )}
      <input
        type="file"
        accept="image/*"
        onChange={handleCoverChange}
        className="mb-6 border border-green-500 p-2 w-full bg-gray-800 text-green-300"
      />

      <div className="flex items-center mb-6">
        <label className="text-green-400 mr-2">Public?</label>
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(e) => setIsPublic(e.target.checked)}
        />
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Collection"}
      </button>

      {message && (
        <p className="mt-4 text-green-400">{message}</p>
      )}
    </div>
  );
}
