import redis from "../../shared/redis/redis.js"

const protect=async(req,res,next)=>{
    try{
        const seasonId=req.cookies.season
        if(!seasonId){
            return res.status(400).json({message:"Unauthorized user"})
        }
        const season=await redis.get(`season-${seasonId}`)
        if(!season){
            return res.status(400).json({message:"Session Expired"})
        }
        req.user=JSON.parse(season)
        next()
    }
    catch(error){
        return res.status(500).json({message:`protect error ${error}`})
    }
} 

export default protect