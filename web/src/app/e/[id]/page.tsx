import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventView } from "@/components/event-view";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SITE } from "@/config/site";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Event #${id} · ${SITE.brand.name}`, description: "RSVP with a deposit. Show up and get it back, plus a share of the no-shows' deposits." };
}

export default async function EventPage({ params }: Props) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-6 pb-16 sm:px-6">
        <EventView id={BigInt(id)} />
      </main>
      <Footer />
    </div>
  );
}
