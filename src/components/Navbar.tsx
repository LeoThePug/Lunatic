"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";

export default function Navbar() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    await signOut(auth);
    router.push("/login");
  };

  return (
    <nav className="bg-gradient-to-r from-cyber-purple to-cyber-pink py-4 px-6 flex justify-between items-center shadow-neon">
      <h1 className="text-cyber-green font-heading text-2xl">
        Lunatic
      </h1>

      <div className="flex gap-4 items-center">
        <Link
          href="/dashboard"
          className="text-cyber-whiteish hover:text-cyber-green transition-colors duration-200"
        >
          Dashboard
        </Link>

        <Link
          href="/library"
          className="text-cyber-whiteish hover:text-cyber-green transition-colors duration-200"
        >
          Library
        </Link>

        <Link
          href="/profile"
          className="text-cyber-whiteish hover:text-cyber-green transition-colors duration-200"
        >
          Profile
        </Link>

        {!loading && !user && (
          <Link
            href="/login"
            className="bg-cyber-green text-cyber-navy px-3 py-2 rounded hover:bg-cyber-pink hover:text-white transition font-heading uppercase text-sm tracking-wide"
          >
            Login
          </Link>
        )}

        {!loading && user && (
          <button
            onClick={handleLogout}
            className="bg-cyber-green text-cyber-navy px-3 py-2 rounded hover:bg-cyber-pink hover:text-white transition font-heading uppercase text-sm tracking-wide"
          >
            Logout
          </button>
        )}
      </div>
    </nav>
  );
}


