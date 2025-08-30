"use client";

export default function TestPage() {
  const testAPI = async () => {
    try {
      const res = await fetch("/api/ai-content", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: "Suggest a TikTok caption for a lofi track.",
        }),
      });

      const data = await res.json();
      console.log("AI Response:", data);
      alert(JSON.stringify(data, null, 2));
    } catch (e) {
      console.error(e);
      alert("API call failed!");
    }
  };

  return (
    <div className="p-10">
      <button
        onClick={testAPI}
        className="bg-green-600 text-white px-4 py-2 rounded"
      >
        Test AI API
      </button>
    </div>
  );
}
