"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export default function CollectionViewerPage() {
  const { collectionId } = useParams();
  const router = useRouter();
  const { user, loading } = useAuth();

  const [collectionData, setCollectionData] = useState<any>(null);
  const [fetching, setFetching] = useState(true);
  const [userTracks, setUserTracks] = useState<any[]>([]);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  // Fetch collection
  useEffect(() => {
    const fetchCollection = async () => {
      if (!collectionId) return;

      setFetching(true);

      try {
        const docRef = doc(db, "collections", collectionId as string);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setCollectionData(docSnap.data());
        } else {
          setCollectionData(null);
        }
      } catch (error) {
        console.error("Error fetching collection:", error);
        setCollectionData(null);
      } finally {
        setFetching(false);
      }
    };

    fetchCollection();
  }, [collectionId]);

  // Fetch user tracks
  useEffect(() => {
    const fetchTracks = async () => {
      if (!user) return;

      const q = query(
        collection(db, "tracks"),
        where("ownerUid", "==", user.uid)
      );

      const snap = await getDocs(q);
      const items = snap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      setUserTracks(items);
    };

    fetchTracks();
  }, [user]);

  const handleAddTracks = async () => {
    if (!collectionId || selectedTrackIds.length === 0) {
      setFeedback("Please select at least one track.");
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const collectionRef = doc(db, "collections", collectionId as string);

      const tracksToAdd = userTracks.filter((track) =>
        selectedTrackIds.includes(track.id)
      );

      await updateDoc(collectionRef, {
        tracks: arrayUnion(...tracksToAdd),
      });

      const snap = await getDoc(collectionRef);
      if (snap.exists()) {
        setCollectionData(snap.data());
      }

      setFeedback(`${tracksToAdd.length} track(s) added successfully!`);
      setSelectedTrackIds([]);
    } catch (error) {
      console.error(error);
      setFeedback("Failed to add tracks.");
    } finally {
      setSaving(false);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleRemoveTrack = async (track: any) => {
    if (!collectionId || !track) return;

    setSaving(true);
    setFeedback(null);

    try {
      const collectionRef = doc(db, "collections", collectionId as string);

      await updateDoc(collectionRef, {
        tracks: arrayRemove(track),
      });

      const snap = await getDoc(collectionRef);
      if (snap.exists()) {
        setCollectionData(snap.data());
      }

      setFeedback(`Track "${track.title}" removed from collection.`);
    } catch (error) {
      console.error(error);
      setFeedback("Failed to remove track.");
    } finally {
      setSaving(false);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  console.log("Collection ID param:", collectionId);
  console.log("Document ref path:", `collections/${collectionId}`);

  if (loading || fetching) {
    return (
      <div className="p-10 text-green-400">
        Loading...
      </div>
    );
  }

  if (!collectionData) {
    return (
      <div className="p-10 text-red-400">
        Collection not found.
      </div>
    );
  }

  return (
    <div className="p-10 max-w-3xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-4">
        {collectionData.title}
      </h1>

      <p className="text-green-300 mb-4">
        {collectionData.description}
      </p>

      {collectionData.coverURL && (
        <img
          src={collectionData.coverURL}
          alt={collectionData.title}
          className="mb-6 rounded shadow w-full max-w-md"
        />
      )}

      {feedback && (
        <p
          className={`mb-4 ${
            feedback.includes("Failed") || feedback.includes("Please")
              ? "text-red-400"
              : "text-green-400"
          }`}
        >
          {feedback}
        </p>
      )}

      <h2 className="text-green-400 text-2xl mb-4">
        Tracks in this Collection
      </h2>

      {collectionData?.tracks?.length > 0 ? (
        <ul className="space-y-2 mb-8">
          {collectionData.tracks.map((track: any) => (
            <li
              key={track.id}
              className="flex justify-between items-center border-b border-green-700 py-2"
            >
              <span className="text-green-300">{track.title}</span>

              <button
                onClick={() => handleRemoveTrack(track)}
                className="bg-red-600 text-white px-2 py-1 rounded hover:bg-red-700 text-xs"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-green-300 mb-8">
          No tracks in this collection yet.
        </p>
      )}

      <h3 className="text-green-400 text-xl mb-2">
        Add Tracks to Collection
      </h3>

      <div className="max-h-48 overflow-y-auto mb-4 space-y-2">
        {userTracks.map((track) => (
          <label
            key={track.id}
            className={`flex items-center cursor-pointer border border-green-700 rounded px-3 py-2 hover:bg-green-800 transition duration-200 ${
              selectedTrackIds.includes(track.id)
                ? "bg-green-700 text-white border-green-800"
                : "bg-gray-800 text-green-300"
            }`}
          >
            <input
              type="checkbox"
              value={track.id}
              checked={selectedTrackIds.includes(track.id)}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedTrackIds((prev) => [...prev, track.id]);
                } else {
                  setSelectedTrackIds((prev) =>
                    prev.filter((id) => id !== track.id)
                  );
                }
              }}
              className="mr-3 h-5 w-5 accent-green-500"
            />
            <span className="text-base">{track.title}</span>
          </label>
        ))}
      </div>

      <button
        onClick={handleAddTracks}
        disabled={saving || selectedTrackIds.length === 0}
        className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-50"
      >
        {saving ? "Saving..." : "Add Selected Tracks"}
      </button>
    </div>
  );
}

