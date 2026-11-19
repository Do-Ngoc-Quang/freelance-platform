import { LEGAL_DOCS } from '@/generated/legal';
import { LegalDocument, PublicShell } from '@/ui';

export const metadata = { title: 'Chính sách bảo mật · Freelance IT Việt Nam' };

export default function PrivacyPage() {
  return <PublicShell><LegalDocument source={LEGAL_DOCS.privacy} /></PublicShell>;
}
