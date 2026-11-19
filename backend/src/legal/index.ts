// Thứ tự quan trọng: consent/versions không phụ thuộc auth, nạp trước để auth import được khi có vòng phụ thuộc.
export { ConsentInput, recordConsents } from './consent';
export { LEGAL_VERSIONS, legalConfirmed } from './versions';
export { LegalModule, LegalService } from './legal.module';
