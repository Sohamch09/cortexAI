import React from 'react'
import { signInWithPopup } from 'firebase/auth'
import { auth, googleProvider } from '../../utils/firebase'
import api from '../../utils/axios'
import { FcGoogle } from "react-icons/fc";
import { useSelector, useDispatch } from 'react-redux';
import { setUserData } from '../redux/UserSlice';


const Home = () => {
  const dispatch = useDispatch()
  const { userdata } = useSelector(state => state.user)
  console.log(userdata)
     const  handleLogin=async(token)=>{
    try{
      const {data}=await api.post("/api/auth/login",{token}) 
      dispatch(setUserData(data))
      console.log(data);
    }
    catch(error){
      console.log(error);
      
    }
  }
  const googleLogin=async()=>{
    const data=await signInWithPopup(auth,googleProvider)
    const token=await data.user.getIdToken()
    console.log(token)
    await handleLogin(token)
    console.log(data)  
  }
  
  return (
    // <div className='h-screen flex bg-[#0d0f14] text-white overflow-hidden'>
    //     <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm'>
    //     <div className='bg-[#1a1f2e] p-8 rounded-lg shadow-2xl w-full max-w-sm'>
    //     <h1 className='text-3xl font-bold mb-6 text-center'>CortexAI</h1>
    //     <p className='text-center text-gray-400 mb-6'>Choose a login method</p>
    //     <div className='flex flex-col gap-4'>
    //       <button 
    //         onClick={googleLogin}
    //         className='flex items-center justify-center gap-2 bg-white text-black px-4 py-2 rounded-md hover:bg-gray-100 transition-colors font-medium'
    //       >
    //         <FcGoogle   size={25} className='text-black'/>
    //         Continue with Google
    //       </button>
    //       {/* Add more login options here if needed */}
    //     </div>
    //     </div>
    //     </div>
    // </div>
     <div className='relative h-screen w-full flex items-center justify-center bg-[#0a0c10] text-white overflow-hidden font-sans'>
      
      {/* Ambient Background Glow Orbs */}
      <div className='absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-[120px] pointer-events-none animate-pulse duration-1000' />
      <div className='absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/15 rounded-full blur-[140px] pointer-events-none' />
      <div className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-cyan-500/10 rounded-full blur-[160px] pointer-events-none' />
      {/* Subtle Grid Background Overlay */}
      <div className='absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none' />
      {/* Glassmorphic Login Modal Card */}
      
      {!userdata && <div className='relative z-10 w-full max-w-md p-8 sm:p-10 mx-4 bg-[#121622]/80 backdrop-blur-2xl rounded-2xl border border-white/10 shadow-[0_0_50px_-12px_rgba(99,102,241,0.25)] flex flex-col items-center'>
        
        {/* Top Badge */}
        <div className='inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium mb-6 tracking-wide'>
          <span className='w-1.5 h-1.5 rounded-full bg-green-400 animate-ping' />
          Next-Gen Autonomous Agents
        </div>
        {/* Brand Title & Subtitle */}
        <h1 className='text-4xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-100 to-indigo-400 bg-clip-text text-transparent mb-3 text-center'>
          CortexAI
        </h1>
        <p className='text-center text-gray-400 text-sm leading-relaxed mb-8 px-2'>
          Enter the neural gateway to deploy, orchestrate, and manage autonomous AI agents.
        </p>
        {/* Action Buttons Section */}
        <div className='w-full flex flex-col gap-4'>
          <button 
            onClick={googleLogin}
            className='group relative w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-50 text-gray-900 px-6 py-3.5 rounded-xl font-semibold text-sm shadow-lg shadow-white/5 hover:shadow-white/10 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 cursor-pointer'
          >
            <FcGoogle size={22} className='transition-transform group-hover:scale-110 duration-300' />
            <span>Continue with Google</span>
          </button>
        </div>
        {/* Security & Footer Notice */}
        {/* <div className='mt-8 pt-6 border-t border-white/5 w-full flex flex-col items-center gap-2'>
          <div className='flex items-center gap-2 text-xs text-gray-500'>
            <svg className='w-3.5 h-3.5 text-emerald-400' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
              <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' />
            </svg>
            <span>Secured via Firebase & Redis Sessions</span>
          </div>
          <p className='text-[11px] text-gray-600 text-center mt-1'>
            By signing in, you agree to CortexAI's Terms of Service & Privacy Policy.
          </p> */}
        {/* </div> */}
      </div>}
      
    </div>
  ) 
}

export default Home

