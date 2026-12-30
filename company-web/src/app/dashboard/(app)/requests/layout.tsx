import { EnquiryInbox } from "@/components/dashboard/enquiries/EnquiryInbox";

export default function EnquiriesLayout({ children }: { children: React.ReactNode }) {
  return <EnquiryInbox>{children}</EnquiryInbox>;
}
