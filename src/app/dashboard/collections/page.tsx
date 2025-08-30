"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

interface Collection {
  id: string;
  title: string;
  description: string;
  slug: string;
  coverURL?: string;
  ownerUid: string;
  createdAt?: any;
}

export default function CollectionsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [collections, setCollections] = useState<Collection[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    const fetchCollections = async () => {
      if (!user) return;

      setFetching(true);

      const q = query(
        collection(db, "collections"),
        where("ownerUid", "==", user.uid),
        orderBy("createdAt", "desc")
      );

      const snapshot = await getDocs(q);

      const items: Collection[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as Omit<Collection, "id">;
        return {
          id: docSnap.id,
          ...data,
        };
      });

      setCollections(items);
      setFetching(false);
    };

    if (user) {
      fetchCollections();
    }
  }, [user]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    // prevent click bubbling to the Link
    e.stopPropagation();

    const confirmDelete = window.confirm(
      "Are you sure you want to delete this collection?"
    );
    if (!confirmDelete) return;

    try {
      await deleteDoc(doc(db, "collections", id));
      setCollections((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error(err);
      alert("Failed to delete collection.");
    }
  };

  if (loading || fetching) {
    return (
      <div className="p-10 text-green-400">
        Loading...
      </div>
    );
  }

  return (
    <div className="p-10 max-w-3xl mx-auto">
      <h1 className="text-green-500 text-3xl mb-8">My Collections</h1>

      <Link
        href="/dashboard/collections/new"
        className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 inline-block mb-6"
      >
        + Create New Collection
      </Link>

      {collections.length === 0 && (
        <p className="text-green-300">
          You have no collections yet.
        </p>
      )}

      <div className="space-y-6">
        {collections.map((col) => (
          <div
            key={col.id}
            className="relative"
          >
            <Link
              href={`/dashboard/collections/${col.id}`}
              className="block border border-green-700 rounded p-4 hover:bg-gray-800"
            >
              <h2 className="text-green-400 text-xl mb-2">
                {col.title}
              </h2>
              <p className="text-green-300 mb-2">{col.description}</p>
              {col.coverURL && (
                <img
                  src={col.coverURL}
                  alt={col.title}
                  className="w-full max-w-xs rounded mb-3"
                />
              )}
            </Link>

            <button
              onClick={(e) => handleDelete(col.id, e)}
              className="absolute top-2 right-2 bg-red-600 text-white px-3 py-2 rounded hover:bg-red-700 text-sm"
            >
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
