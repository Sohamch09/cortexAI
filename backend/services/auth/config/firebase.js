import admin from "firebase-admin"
import {cert,initializeApp} from "firebase-admin";

import serviceAccount from "../serviceAccountKey.json" with {type:"json"};

export const app=initializeApp({
  credential: cert(serviceAccount)
});


// just modified the code given by firebase  to make it work follwing my project structure.


