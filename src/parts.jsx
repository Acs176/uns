const Icon = ({ d, size = 24, w = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const Up = () => <Icon d="M12 19V5M6 11l6-6 6 6" w={2.1} />;
export const Down = () => <Icon d="M12 5v14M6 13l6 6 6-6" size={20} />;
export const Back = () => <Icon d="M15 5l-7 7 7 7" />;
export const Close = () => <Icon d="M7 7l10 10M17 7L7 17" size={22} />;
export const Bell = () => <Icon d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4" size={22} w={1.6} />;
export const Clock = ({ label }) => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" role="img" aria-label={label}><circle cx="6" cy="6" r="4.800" /><path d="M6 3.500V6l1.700 1" /></svg>;
export const Ticks = ({ two, label }) => (
  <svg width={two ? 19 : 14} height="12" viewBox={two ? "0 0 19 12" : "0 0 14 12"} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
    <path d={"M1.200 6.400l3.700 3.700L12.400 2" + (two ? "M9 9l1.200 1.100L17.700 2" : "")} />
  </svg>
);
// each person is a small light: a (who made the chat) honey, b rose
export const Orb = ({ role, size = 42 }) => <span className={`orb ${role}`} style={{ "--s": `${size}px` }} aria-hidden="true" />;
