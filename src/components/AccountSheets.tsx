import { acceptMoveOffer, declineMoveOffer, useMoveOffer } from '../lib/account';
import { authSheet } from '../lib/ui';
import { AuthForm } from './AuthForm';
import { Sheet } from './Sheet';

/** The sign-in sheet, wherever a guest reaches for an account-only action. */
export function AuthSheetHost() {
  const open = authSheet.use();
  if (!open) return null;
  return (
    <Sheet title="Account" onClose={() => authSheet.set(false)}>
      <AuthForm onSuccess={() => authSheet.set(false)} />
    </Sheet>
  );
}

/** Once, right after a first sign-in: bring this device's playlists along? */
export function MoveOfferHost() {
  const open = useMoveOffer();
  if (!open) return null;
  return (
    <Sheet title="This device" onClose={declineMoveOffer}>
      <p className="muted">Playlists and favourites kept here — move them into your account?</p>
      <div className="row wrap">
        <button type="button" className="btn on" onClick={() => void acceptMoveOffer()}>Move them</button>
        <button type="button" className="btn ghost" onClick={declineMoveOffer}>Not now</button>
      </div>
    </Sheet>
  );
}
