import Chat from "./Chat.jsx";
import Setup, { Invite, Words } from "./Setup.jsx";
import { useTalk } from "./talk.js";

export default function App() {
  const { ready, me } = useTalk();
  if (!ready) return null;
  if (!me) return <Setup />;
  if (!me.wordsKept) return <Words me={me} />;
  return me.peer ? <Chat /> : <Invite me={me} />;
}
