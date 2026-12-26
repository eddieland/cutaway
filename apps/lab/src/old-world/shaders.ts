import { materialIds } from './materials.ts'

export const vertexSource = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 color;
layout(location=2) in vec3 code;
layout(location=3) in vec4 place;
layout(location=4) in vec4 clothes;
layout(location=5) in vec4 pose;
uniform vec3 eye, rightDir, upDir, forwardDir;
uniform vec2 focal;
uniform float time;
uniform mat4 lightSpace;
out vec3 world;
flat out float tag, surface;
out vec3 local;
uniform int mode;
out vec3 pigment;

vec3 unpackDye(float value){
    uint c=uint(value);
    return vec3(c>>16,(c>>8)&255u,c&255u)/255.;
}
void main(){
    float hat=mod(pose.w,4.);
    float tool=floor(pose.w/4.);
    vec3 p=pos, c=color/255.;
    local=pos;
    surface=code.z;
    tag=mode==1?0.:code.x;
    float part=code.x;
    float dye=code.y;
    if(part==10. && mode==0){
        gl_Position=vec4(pos.xy,.99999,1.);
        world=pos;
        return;
    }
    if(mode==1){
        if(dye==1.) c*=unpackDye(clothes.x);
        if(dye==2.) c*=unpackDye(clothes.y);
        if(dye==3.) c*=unpackDye(clothes.z);
        if(dye==4.) c*=unpackDye(clothes.w);
        if(dye>=9. && tool!=dye-8.) p=vec3(.28,.78,.091);
        if(part>0. && part<=4.){
            bool leg=part<3.;
            float a=part==1.?pose.x:part==2.?-pose.x:part==3.?pose.y:pose.z;
            float y=leg?.848:1.427;
            p.y-=y;
            p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;
            p.y+=y;
        }
        if(part==5.){
            p.x+=.22*sin(time*2.+place.x)*(1.54-p.y);
        }
        {
            float a=place.w;
            p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            p.y+=abs(pose.x)*.055;
        }
        p+=place.xyz;
    }else{
        if(mode==2){
            float a=place.w;
            {
                p*=clothes.x;
                p.xy=mat2(cos(clothes.y),-sin(clothes.y),sin(clothes.y),cos(clothes.y))*p.xy;
                p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            }
            p+=place.xyz;
            c*=clothes.z;
        }
        if(part==2.) p.x+=.14*sin(3.*time+p.x*2.+p.y)*dye;
        if(part==3.) p.x+=mod(time*.38,230.);
        if(part==4.) c+=.047*sin(p.z*4.+p.x*3.+time*2.);
        if(part==8. || part==9.) p.z+=(part==8.?1.:-1.)*.86*sin(time*1.4);

    }
    world=p;
#ifdef DEPTH
    gl_Position=lightSpace*vec4(p,1.);
#else
    vec3 v=p-eye;
    float z=dot(v,forwardDir);
    gl_Position=vec4(dot(v,rightDir)*focal.x,dot(v,upDir)*focal.y,z*1.0005-.16,z);
    float tint=mode==1?(hat>2.5||part==5.?1.:.84):.77;
    pigment=mix(vec3(dot(c,vec3(.32,.56,.12))),c,tint);
#endif
}`

export const fragmentSource = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world, pigment;
flat in float tag,surface;
in vec3 local;
uniform highp sampler2DArray patterns;
uniform sampler2D contact;
uniform vec2 origin;
${materialIds}
uniform sampler2DShadow depthMap;
uniform mat4 lightSpace;
uniform vec3 sun,eye,haze;
uniform float day;
uniform int tier;
uniform vec2 texel;
out vec4 pixel;

float visibility(vec3 normal){
    vec3 q=(lightSpace*vec4(world+normal*(texel.y*.65),1.)).xyz*.5+.5;
    float edge=max(abs(q.x-.5),abs(q.y-.5));
    if(edge>=.5) return 1.;
    if(tier<2)return mix(texture(depthMap,q),1.,smoothstep(.42,.5,edge));
    vec2 o=vec2(.75,.25)*texel.x;
    float s=texture(depthMap,q+vec3(o,0.))+texture(depthMap,q-vec3(o,0.));
    o=vec2(-o.y,o.x);
    s+=texture(depthMap,q+vec3(o,0.))+texture(depthMap,q-vec3(o,0.));
    return mix(s*.25,1.,smoothstep(.42,.5,edge));
}

vec3 paintGround(out float seal) {
    vec2 p=world.xz;
    vec2 turf=texture(patterns,vec3(p*.35,GRASS)).rg;
    vec2 a=abs(p);
    float r=max(a.x,a.y);
    float t=min(a.x,a.y)-1.98;
    if(p.x<36. && p.x>-36.)t=min(t,abs(p.y-39.)-2.13);
    float road=min(t,(a.x+a.y-11.)*.71)+(turf.y-.5)*1.43;
    float width=max(.055,fwidth(road)*.43);
    float onRoad=1.-smoothstep(-width,width,road);
    float paved=1.-smoothstep(14.6,16.1,r+turf.y);
    vec2 joints=texture(patterns,vec3(p*.242,COBBLE)).rg;
    float grit=texture(patterns,vec3(p*.42,PATH)).r;
    vec3 grass=vec3(.371,.439,.173)*(1.25*turf.r+.38);
    vec3 soil=vec3(.58,.451,.278)*(1.36*grit+.32);
    vec3 stones=vec3(.628,.531,.422)*(.1+1.76*joints.r);
    vec3 base=surface==GRASS?grass:mix(pigment,vec3(.61,.65,.68),surface==SNOW?.34:0.);
    if(surface!=GRASS)base*=.44+texture(patterns,vec3(p*.23,surface)).r*1.16;
    if(surface==SNOW){
        soil=vec3(.51,.53,.53)*(.46+grit);
        vec2 trail=vec2(p.x+.19*sin(p.y*1.3),p.y);
        float stepZ=fract(trail.y*1.31);
        float foot=abs(trail.x-.31*sign(fract(trail.y*.655)-.5));
        if(foot<.112 && (abs(stepZ-.31)<.17 || abs(stepZ-.65)<.081))
            soil*=.61+.39*smoothstep(18.,34.,length(world-eye));
    }
    if(surface==SAND)soil=mix(soil,base,.62);
    seal=onRoad*paved*joints.y;
    vec3 c=mix(base,mix(soil,stones,paved),onRoad);
    vec2 uv=(p-origin)/32.;
    float fade=smoothstep(.43,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    return c*(1.-(1.-fade)*texture(contact,uv).r*.83);
}
vec3 finish(vec3 c){
    if(surface==PLAIN) return c;
    vec3 axis=abs(cross(dFdx(local),dFdy(local)));
    vec2 uv=axis.y>max(axis.x,axis.z)?local.xz:vec2(axis.x>axis.z?local.z:local.x,local.y);
    if(surface==TILE)uv=abs(axis.z)>abs(axis.x)?local.xz:local.zx;

    float freq=surface==CLOTH||surface==METAL||surface==MAIL?.92:surface==TILE?.356:.43;
    vec2 tex=texture(patterns,vec3(uv*freq,surface)).rg;
    c*=tex.r*1.98;
    if(surface==STONE){
        float moss=1.-smoothstep(.17,.95,world.y+(.5-tex.y)*.8);
        c=mix(c,c*vec3(.53,.69,.33),moss);
    }
    if(surface==PLASTER){
        float stud=abs(fract((world.x+1.)/.76)-.5);
        float edge=min(abs(world.y-3.35),abs(world.y-4.));
        c*=.75+.25*smoothstep(0.,.41,edge)-.12*smoothstep(.31,.49,stud);
    }
    return c;
}

void main(){
    if(tag==10.){
        pixel=vec4(mix(haze,mix(vec3(.05,.09,.2),vec3(.34,.56,.75),day),max(0.,world.y)),1.);
        return;
    }
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    float light=visibility(n)*max(0.,dot(sun,n));
    vec3 sky=mix(vec3(.44,.36,.29),vec3(.48,.56,.69),n.y*.5+.5);
    float seal=0.;
    vec3 c=tier==0?pigment:tag==11.?paintGround(seal):finish(pigment);
    vec3 lit=c*(sky+light*vec3(.83,.707,.52));
    lit=lit/(1.+max(lit-vec3(.76),0.)*.61);
    lit*=mix(vec3(.42,.55,.84),vec3(1.),day);
    if(tag==1.) lit=mix(vec3(1.,.75,.28),pigment,day);
    if(tag==3.) lit=mix(haze,vec3(.97,.94,.85),day);
    float fog=smoothstep(15.,110.,length(world-eye))*.94;
    pixel=vec4(mix(lit,haze,fog),1.);
}`
