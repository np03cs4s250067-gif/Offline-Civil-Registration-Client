import { useState } from 'react';
import { exportPublicKey, generateOfficerKeyPair, savePrivateKey, signRecord } from './crypto/keys';
import { saveRecordOffline } from './db/localStore';

function App() {
  const [status, setStatus] = useState('');

  const handleSetup = async () => {
    setStatus('Generating Keys...');
    const keyPair = await generateOfficerKeyPair();
    const publicKeyJwk = await exportPublicKey(keyPair.publicKey);
    await savePrivateKey(keyPair.privateKey);
    
    setStatus('Signing and Saving Record...');
    
    const recordData = {
      event_type: 'birth',
      citizen_name: 'Test Citizen',
      event_date: '2026-12-06'
    };

    // Yo line le data lai sign garchha (Hash + Signature)
    const { hash, signature } = await signRecord(keyPair.privateKey, recordData);

    // Signed data lai IndexedDB ma save garchha
    await saveRecordOffline({
      ...recordData,
      hash_value: hash,
      signature: signature,
      public_key: publicKeyJwk
    });
    
    setStatus('Success! Signed & Saved. Check DevTools.');
  };

  return (
    <div style={{ padding: '50px' }}>
      <h1>Offline Registration Engine</h1>
      <button onClick={handleSetup} style={{ padding: '15px', fontSize: '16px' }}>
        Generate Keys & Sign Test Record
      </button>
      <p>{status}</p>
    </div>
  );
}

export default App;