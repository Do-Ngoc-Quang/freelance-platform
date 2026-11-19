import { LEGAL_DOCS } from '@/generated/legal';
import { LegalDocument, PublicShell } from '@/ui';

export const metadata = { title: 'Điều khoản sử dụng · Freelance IT Việt Nam' };

export default function TermsPage() {
  return <PublicShell><LegalDocument source={LEGAL_DOCS.terms} /></PublicShell>;
}
