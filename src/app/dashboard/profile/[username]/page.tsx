"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useParams } from "next/navigation";

export default function PublicProfilePage() {
  const params = useParams();
  const username = params?.username as string;

  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!username) return;

    const loadProfile = async () => {
      try {
        // lookup uid from username
        const usernameDoc = await getDoc(doc(db, "usernames", username));
        if (!usernameDoc.exists()) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        const { uid } = usernameDoc.data() as any;

        // lookup profile data
        const profileDoc = await getDoc(doc(db, "profiles", uid));
        if (!profileDoc.exists()) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        setProfile(profileDoc.data());
        setLoading(false);
      } catch (error) {
        console.error(error);
        setNotFound(true);
        setLoading(false);
      }
    };

    loadProfile();
  }, [username]);

  if (loading) {
    return <p className="text-green-300">Loading profile...</p>;
  }

  if (notFound) {
    return <p className="text-red-400">Profile not found.</p>;
  }

  return (
    <div className="p-10 max-w-xl mx-auto">
      {profile?.photoURL && (
        <img
          src={profile.photoURL}
          alt={profile.displayName || profile.username}
          className="w-32 h-32 rounded-full object-cover border border-green-500 mb-4"
        />
      )}

      <h1 className="text-green-400 text-3xl mb-2">
        {profile?.displayName || profile?.username}
      </h1>

      <p className="text-green-300 mb-4">{profile?.bio}</p>
    </div>
  );
}
