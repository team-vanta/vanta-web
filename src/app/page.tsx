import Image from "next/image";
import { ViewerLoader } from "@/components/viewer/ViewerLoader";

export default function Home() {
  return (
    <main className="relative h-dvh overflow-hidden">
      <ViewerLoader />
      <h1 className="pointer-events-none absolute left-6 top-6 sm:left-10 sm:top-10">
        <Image src="/vanta-wordmark-dark.svg" alt="VANTA" width={131} height={30} priority />
      </h1>
    </main>
  );
}
