import { Footer } from "@/app/_components/footer";
import { Navbar } from "@/app/_components/navbar";
import { FormationsChrome } from "./formations-chrome";

export default function FormationsLayout({
  children,
}: LayoutProps<"/formations">) {
  return (
    <FormationsChrome navbar={<Navbar />} footer={<Footer />}>
      {children}
    </FormationsChrome>
  );
}
