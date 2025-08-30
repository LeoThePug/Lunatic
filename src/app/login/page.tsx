"use client";

import { useState, useEffect } from "react";
import { auth } from "@/lib/firebase";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [newAccount, setNewAccount] = useState(false);

  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.push("/dashboard");
    }
  }, [loading, user, router]);

  const handleSubmit = async () => {
    try {
      if (newAccount) {
        await createUserWithEmailAndPassword(auth, email, password);
        setMessage("Account created! Redirecting...");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        setMessage("Login successful! Redirecting...");
      }
      // no immediate router.push here, let useEffect handle redirect
      setEmail("");
      setPassword("");
    } catch (error: any) {
      console.error(error);
      setMessage(error.message || "An error occurred during login.");
    }
  };

  // ✅ Provide safe fallback for initial loading state
  if (loading) {
    return (
      <div className="p-10 text-green-400">
        Loading...
      </div>
    );
  }

  // ✅ When user is logged in, show message until redirect fires
  if (!loading && user) {
    return (
      <div className="p-10 text-green-400">
        Redirecting to dashboard...
      </div>
    );
  }

  // ✅ When logged out, show login form
  return (
    <div className="max-w-md mx-auto p-10">
      <h1 className="text-green-500 text-3xl mb-6">
        {newAccount ? "Create Account" : "Login"}
      </h1>

      <input
        type="email"
        placeholder="Email"
        className="border border-gray-300 p-2 w-full mb-3"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <input
        type="password"
        placeholder="Password"
        className="border border-gray-300 p-2 w-full mb-3"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <button
        onClick={handleSubmit}
        className="bg-green-600 text-white px-4 py-2 w-full mb-4"
      >
        {newAccount ? "Sign Up" : "Login"}
      </button>

      <button
        onClick={() => {
          setNewAccount(!newAccount);
          setMessage("");
        }}
        className="text-green-400 underline text-sm"
      >
        {newAccount
          ? "Already have an account? Login instead."
          : "New here? Create an account."}
      </button>

      {message && (
        <p className="text-green-400 mt-4">{message}</p>
      )}
    </div>
  );
}
