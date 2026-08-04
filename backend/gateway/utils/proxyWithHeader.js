import proxy from "express-http-proxy"

export const proxyWithHeader=(serviceUrl)=>{
    return proxy(serviceUrl,{
        proxyReqOptDecorator:(proxyReqOpts,SrcReq)=>{
            if(SrcReq.user){
                proxyReqOpts.headers["x-user-id"]=SrcReq.user.userId
            }
        }
    })
}