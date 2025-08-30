"use client";

import { auth } from "@/lib/firebase";
import { useAuthState } from "react-firebase-hooks/auth";
import ProfileForm from "@/components/profileForm";

export default function ProfilePage() {
  const [user, loading] = useAuthState(auth);

  if (loading) {
    return <p className="text-green-300">Loading...</p>;
  }

  if (!user) {
    return <p className="text-red-400">Please sign in.</p>;
  }

  return (
    <div className="p-10">
      <h1 className="text-green-500 text-3xl mb-6">Edit Your Profile</h1>
      <ProfileForm user={user} />
    </div>
  );
}
