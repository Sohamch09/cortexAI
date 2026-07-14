import { getAuth } from "firebase-admin/auth"
import {app} from "../config/firebase.js"
import User from "../model/user.model.js"
import { createConnection } from "mongoose"
import crypto from "crypto"
import redis from "../../../shared/redis/redis.js"
import { log } from "console"


export const login =async(req,res)=>{
    try{
        const {token}=req.body
        const decoded= await getAuth(app).verifyIdToken(token)
        // decoded.verifyIdToken(token)

        let user=await User.findOne({
            firebaseUid:decoded.uid
        })

        if(!user){
            user=await User.create({
                firebaseUid:decoded.uid,
                name:decoded.name,
                email:decoded.email,
                avatar:decoded.picture
            })
        }

        const seasonId=crypto.randomUUID()
        await redis.set(`season-${seasonId}`,JSON.stringify({
            userId:user._id,
            name:user.name,
            email:user.email,
            avatar:user.avatar
        }),"EX",7*24*60*60)

        res.cookie("season",seasonId,{
            httpOnly:true,
            secure:false,
            sameSite:"strict",
            maxAge:7*24*60*60*1000
        })
        return res.status(200).json(user)
    }
    catch(error){
        return res.status(500).json({message:`login error ${error}`})
    }
}

export const logout=async(req,res)=>{
    try{
        const seasonId=req.cookies?.season
        await redis.del(`season-${seasonId}`)
        res.clearCookie("season")
        return res.status(200).json({message:"logout success"})
    }
    catch(error){
        return res.status(500).json({message:`logout error ${error}`})
    }
} 


// for making this login controller ,first we have to know the controller , so for that we will create a frontend for better understanding.

// So at frontend we'll fisrt make a button from there (after clicking the button) we'll get the google authentication token from google.
// for that we have to use the google authntication library for that we have to install the google auth library.