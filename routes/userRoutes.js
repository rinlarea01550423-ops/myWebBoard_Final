// express module 불러오기
const express=require('express');
// 라우터 생성
const router=express.Router();
// 라우팅 설정
router.route('/reg')
.get((req,res)=>{
    res.render('register');
})
.post(async(req,res)=>{
    // post data 가져오기
    const {userid, passwd, name, email}=req.body;  //body.userid 이런 식으로도 받아올 수 있음
    if(!userid || !passwd || !name || !email){
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // mysql 연결 불러오기
    let dbConn=require('../db/dbConnect');
    // 사용자 존재 여부 조회
    try{
        let sql=`select * from user where userid='${userid}'`;
        let [rows]=await dbConn.query(sql); //배열로 들어옴
        if(rows.length>0){
            console.error('중복 아이디');
            return res.render('register_res', {error: true, msg: '이미 사용중인 아이디입니다.'});
        }
    } catch(err){
        console.error('select 쿼리 실행 오류 발생:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
    // 사용자 추가
    try{
        let sql=`insert into user values('${userid}', password('${passwd}'), '${name}', '${email}', now())`;
        let [results]=await dbConn.query(sql);
        console.log('사용자 등록 성공:', results);
        return res.render('register_res', {error: false, name: name});
    } catch(err){
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

router.route('/login')
.get((req,res)=>{
    res.render('login');
})
.post(async(req,res)=>{
    // post data 가져오기
    const {userid, passwd}=req.body;  //body.userid 이런 식으로도 받아올 수 있음
    if(!userid || !passwd){
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // mysql 연결 불러오기
    let dbConn=require('../db/dbConnect');
    // 사용자 존재 여부 조회
    try{
        let sql=`select * from user where userid='${userid}' and passwd=password('${passwd}')`; //암호문을 평문으로 바꾸진 못하기 때문에 패스워드를 암호문으로 비교해줌.
        let [rows]=await dbConn.query(sql); //배열로 들어옴
        if(rows.length==0){
            console.error('로그인 실패');
            return res.render('login_res', {error: true, msg: '아이디 또는 비밀번호가 일치하지 않습니다.'});
        }
        // 로그인 성공
        let name=rows[0].name; //배열 슬라이싱.속성명

        // 세션에 사용자 정보 저장
        req.session.userid=userid;
        req.session.name=name;

        // 게시판 목록 페이지로 이동
        return res.redirect('/board/list');
    } catch(err){
        console.error('select 쿼리 실행 오류 발생:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

router.route('/info')
.get((req, res)=>{
    // 세션에서 로그인 사용자 정보 가져오기
    const userid=req.session.userid;
    const name=req.session.name;
    if(!userid || !name){
        return res.redirect('/users/login');
    }
    return res.render('info', {userid: userid, name: name});
});

router.route('/logout')
.get((req, res)=>{
    req.session.destroy((err)=>{
        if(err){
            return res.status(500).send('로그아웃 오류');
        }
        return res.redirect('/users/login');
    });
});

module.exports=router;