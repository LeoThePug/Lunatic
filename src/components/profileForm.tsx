"use client";

import { useEffect, useState } from "react";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import {
  doc,
  getDoc,
  setDoc,
} from "firebase/firestore";
import { db, storage } from "@/lib/firebase";

export default function ProfileForm({ user }: { user: any }) {
  const [profile, setProfile] = useState<any>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [previewURL, setPreviewURL] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Load profile data on mount
  useEffect(() => {
    if (!user) return;

    const loadProfile = async () => {
      try {
        const docRef = doc(db, "profiles", user.uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          setProfile(data);
          setDisplayName(data.displayName || "");
          setBio(data.bio || "");

          if (data.photoURL) {
            setPreviewURL(data.photoURL);
          }
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadProfile();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;

    setSaving(true);

    try {
      let photoURL = previewURL || "";

      if (photo) {
        // upload photo
        const storageRef = ref(
          storage,
          `profileImages/${user.uid}/${photo.name}`
        );
        const uploadResult = await uploadBytes(storageRef, photo);
        photoURL = await getDownloadURL(uploadResult.ref);
      }

      const profileData = {
        displayName,
        bio,
        photoURL,
      };

      await setDoc(doc(db, "profiles", user.uid), profileData, { merge: true });

      alert("Profile saved!");
    } catch (err: any) {
      console.error(err);
      alert("Error saving profile: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhoto(file);
      setPreviewURL(URL.createObjectURL(file));
    }
  };

  return (
    <div className="bg-gray-900 p-6 rounded shadow text-green-300">
      {/* PHOTO PREVIEW AT TOP */}
      {previewURL && (
        <div className="mb-6 flex justify-center">
          <img
            src={previewURL}
            alt="Profile Preview"
            className="w-32 h-32 object-cover rounded-full border border-green-500"
          />
        </div>
      )}

      <h1 className="text-green-500 text-3xl mb-6">
        Edit Your Profile
      </h1>

      <div className="mb-4">
        <label className="block mb-2 text-green-400">Display Name</label>
        <input
          type="text"
          className="border border-gray-700 p-2 w-full bg-gray-800 text-green-300"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </div>

      <div className="mb-4">
        <label className="block mb-2 text-green-400">Bio</label>
        <textarea
          className="border border-gray-700 p-2 w-full bg-gray-800 text-green-300"
          rows={4}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        ></textarea>
      </div>

      <div className="mb-4">
        <label className="block mb-2 text-green-400">
          Profile Photo
        </label>

        <input
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="border border-gray-700 p-2 w-full bg-gray-800 text-green-300"
        />
      </div>

      <button
        onClick={handleSave}
        className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-50"
        disabled={saving}
      >
        {saving ? "Saving..." : "Save Profile"}
      </button>
    </div>
  );
}
