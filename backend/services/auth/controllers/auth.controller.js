import { getAuth } from "firebase-admin/auth"
import {app} from "../config/firebase.js"


export const login =async(req,res)=>{
    try{
        const {token}=req.body
        const decoded=getAuth(app).verifyIdToken(token)
        // decoded.verifyIdToken(token)
    }
    catch(error){

    }
}

// for making this login controller ,first we have to know the controller , so for that we will create a frontend for better understanding.

// So at frontend we'll fisrt make a button from there (after clicking the button) we'll get the google authentication token from google.
// for that we have to use the google authntication library for that we have to install the google auth library.