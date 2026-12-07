import type { Metadata } from "next";
import GiftCardsLanding from "@/components/gift-cards/GiftCardsLanding";

export const metadata: Metadata = {
  title: "Gift Cards | Nothing but adventures",
  description: "Give the gift of adventure. Send a gift card for any amount or gift a specific trip, delivered instantly or on the perfect day.",
};

export default function GiftCardsPage() {
  return <GiftCardsLanding />;
}
