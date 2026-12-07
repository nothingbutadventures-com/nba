import type { Metadata } from "next";
import PublicLeadForm from "@/components/forms/PublicLeadForm";

// Static title on purpose: fetching the form here would count a second "view" per visit.
export const metadata: Metadata = {
  title: "Get in touch | Nothing but adventures",
  robots: { index: false, follow: false },
};

export default async function PublicFormPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <main className="min-h-screen w-full bg-transparent px-3 py-6 sm:px-6 sm:py-10 flex items-start justify-center">
      <PublicLeadForm slug={slug} />
    </main>
  );
}
