"use client";

import { useState } from "react";
import { auth, db } from "@/lib/firebase";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const handleSignup = async () => {
    try {
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      const user = userCredential.user;

      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: user.email,
        role: "free",
        createdAt: serverTimestamp(),
      });

      setMessage("User created successfully!");
    } catch (error: any) {
      console.error(error);

      if (error.code === "auth/email-already-in-use") {
        setMessage("This email is already registered. Please log in instead.");
      } else if (error.code === "auth/invalid-email") {
        setMessage("That email address is invalid. Please try again.");
      } else if (error.code === "auth/weak-password") {
        setMessage("Password is too weak. It should be at least 6 characters.");
      } else {
        setMessage(error.message);
      }
    }
  };

  return (
    <div className="p-10 max-w-md mx-auto">
      <h1 className="text-green-500 text-xl mb-4">Sign Up</h1>

      <input
        className="border border-gray-300 p-2 w-full mb-3"
        type="email"
        placeholder="Email"
        onChange={(e) => setEmail(e.target.value)}
      />

      <input
        className="border border-gray-300 p-2 w-full mb-3"
        type="password"
        placeholder="Password"
        onChange={(e) => setPassword(e.target.value)}
      />

      <button
        className="bg-green-600 text-white px-4 py-2 w-full"
        onClick={handleSignup}
      >
        Sign Up
      </button>

      {message && (
        <p className="mt-4 text-green-400">
          {message}
        </p>
      )}
    </div>
  );
}
