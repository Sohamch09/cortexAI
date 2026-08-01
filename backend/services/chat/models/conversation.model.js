import mongoose from "mongoose"
const conversationSchema=new mongoose.Schema({
    title:{
        type:String,
        default:"New Chat"
    },
    userId:{
        type:String
    }
},{
    timestamps:true
})

const conversation=mongoose.model("conversation",conversationSchema)
export default conversation

// Next day will be creating controller(new file under controllers folder) for creating the conversation and saving the messages.
