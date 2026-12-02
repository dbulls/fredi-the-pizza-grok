import Link from "next/link";
import { CustomerScreen } from "@/components/customer/CustomerScreen";

export default function HomePage() {
  return (
    <main>
      <h1>Fredi the Pizza Grok</h1>
      <CustomerScreen />
      <p>
        <Link href="/ops">Open ops</Link>
      </p>
    </main>
  );
}
