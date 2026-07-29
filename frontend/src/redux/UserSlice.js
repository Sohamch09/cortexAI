import { createSlice } from "@reduxjs/toolkit";

const UserSlice=createSlice({
    name:"user",
    initialState:{
        userdata:null,
    },
    reducers:{
        setUserData:(state,action)=>{
            state.userdata=action.payload
        }
    }
    
})

export const {setUserData}=UserSlice.actions
export default UserSlice.reducer