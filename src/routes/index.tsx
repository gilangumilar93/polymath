import { createFileRoute } from "@tanstack/react-router";
import { Polymath } from "@/components/polymath/app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <Polymath />;
}
