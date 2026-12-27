export const generateOfficerKeyPair = async () => {
  try {
    const keyPair = await window.crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false, 
      ["sign", "verify"]
    );
    console.log("Key Pair Generated! Extractable:", keyPair.privateKey.extractable);
    return keyPair;
  } catch (error) {
    console.error("Error generating keys:", error);
  }
};

export const exportPublicKey = async (publicKey) => {
  const jwk = await window.crypto.subtle.exportKey("jwk", publicKey);
  return JSON.stringify(jwk);
};

export const savePrivateKey = async (privateKey) => {
  const { initDB } = await import('../db/localStore.js');
  const db = await initDB();
  await db.put('keys', privateKey, 'officer_private_key');
  console.log("Private key securely saved.");
};
export const signRecord = async (privateKey, recordData) => {
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(JSON.stringify(recordData));
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', dataBuffer);
  
  const signatureBuffer = await window.crypto.subtle.sign(
    { name: "ECDSA", hash: { name: "SHA-256" } },
    privateKey,
    hashBuffer
  );

  return {
    hash: Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join(''),
    signature: Array.from(new Uint8Array(signatureBuffer)).map(b => b.toString(16).padStart(2, '0')).join('')
  };
};