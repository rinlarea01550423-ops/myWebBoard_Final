// express module 불러오기
const express=require('express');
// 라우터 생성
const router=express.Router();

// 로그인 여부 확인
router.use((req, res, next)=>{
    if(!req.session.userid){
        return res.redirect('/users/login');
    }
    next();
})
// 라우팅 설정
router.route('/write')
.get((req,res)=>{
    res.render('write');
})
.post(async(req, res)=>{
    // post data 가져오기
    const userid=req.session.userid;
    const {title, content}=req.body;  //body.userid 이런 식으로도 받아올 수 있음
    if(!userid || !title || !content){
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // mysql 연결 불러오기
    let dbConn=require('../db/dbConnect');
    // 글 등록
    try{
        let sql=`insert into board values(NULL, ?, ?, ?, 0, now(), '')`;
        let [results]=await dbConn.query(sql, [userid, title, content]);
        console.log('글쓰기 성공:', results);
        return res.redirect('/board/list');
    } catch(err){
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

// 리스트 페이지
router.route('/list{/*page}') // 선택적 파라메터로 page 값 받기
.get(async (req, res)=>{
    let page=Number(req.params.page || 0); //page가 없으면 0
    let keyword=req.query.keyword || '';
    let searchType=req.query.searchType || 'title';
    let sort=req.query.sort || 'latest';
    let mode=req.query.mode || 'all';
    // 검색 조건
    let searchColumn='title';
    if(searchType=='content'){
        searchColumn='content';
    }
    else if(searchType=='userid'){
        searchColumn='userid';
    }
    else{
        searchType='title';
    }
    // 정렬 조건
    let orderBy='idx desc';
    if(sort=='oldest'){
        orderBy='idx asc';
    }
    else if(sort=='hit'){
        orderBy='hit desc, idx desc';
    }
    else{
        sort='latest';
    }
    if(!Number.isInteger(page) || page<0){
        page=0;
    }
    // db 연결
    let dbConn=require('../db/dbConnect');
    // 전체 글의 수 확인
    let totalCount=0; // 전체 글 수
    let pageCount=5; //페이지당 글 수
    let totalPage=0; //전체 페이지 수
    let offset=0; // 페이지의 첫 글의 위치
    try{
        let sql=`select count(*) as cnt from board where ${searchColumn} like ?`;
        let params=[`%${keyword}%`];
        if(mode=='my'){
            sql+=' and userid=?';
            params.push(req.session.userid);
        }
        let [results]=await dbConn.query(sql, params);
        totalCount=results[0].cnt;
        if(totalCount==0){
            let views=`select idx, title, hit from board order by hit desc limit 3`;
            let [popular]=await dbConn.query(views);
            return res.render('empty', {name: req.session.name, keyword: keyword, searchType:searchType, sort:sort, mode:mode, popular:popular, page:0});
        }
        totalPage=Math.ceil(totalCount/pageCount);
        if(page<0) page=0;
        if(page>=totalPage) page=totalPage-1;
        offset=page*pageCount;
    } catch(err){
        console.error('전체 글 개수 조회 오류:', err);
        return res.status(400).send('게시판 목록 조회 오류');
    }
    // 해당 페이지의 글 목록 조회
    try{
        //let sql=`select * from board order by idx desc limit ${offset}, ${pageCount}`;
        let sql=`select idx, userid, title, reg_date, hit from board where ${searchColumn} like ?`;
        let params=[`%${keyword}%`];
        if(mode=='my'){
            sql+=' and userid=?';
            params.push(req.session.userid);
        }
        sql+=` order by ${orderBy} limit ?, ?`;
        params.push(offset, pageCount);
        let [rows]=await dbConn.query(sql, params);
        let views=`select idx, title, hit from board order by hit desc limit 3`;
        let [popular]=await dbConn.query(views);
        return res.render('list', {rows:rows, page:page, totalPage:totalPage, name:req.session.name,
                totalCount:totalCount, keyword:keyword, searchType:searchType, sort:sort, mode:mode, popular:popular});
    }catch(err){
        console.error(`${page} 페이지 글목록 조회 오류:`, err);
        return res.status(400).send('게시판 목록 조회 오류');
    }
});

//글 보기
router.route('/view/:idx')
.get(async (req, res)=>{
    // 글번호 파라메터 받기
    let idx=req.params.idx;

    // 기존 목록 페이지 번호 가져오기
    let page=Number(req.query.page || 0);
    let keyword=req.query.keyword || '';
    let searchType=req.query.searchType || 'title';
    let sort=req.query.sort || 'latest';
    let mode=req.query.mode || 'all';

    if (!Number.isInteger(page) || page<0){
        page=0
    }

    // db 연결
    let dbConn=require('../db/dbConnect');

    function nl2br(str){
        if(typeof str != 'string') return str;
        return str.replace(/\n/g, '<br>');
    }

    try{
        // 해당 글 불러오기
        let sql=`select * from board where idx=?`;
        let [rows]=await dbConn.query(sql, [idx]);
        if (rows.length==0) return res.status(400).send('글이 존재하지 않습니다.');
        if(rows[0].userid!=req.session.userid){
            let sql=`update board set hit=hit+1 where idx=?`;
            await dbConn.query(sql, [idx]);
            rows[0].hit=Number(rows[0].hit)+1;
        }
        // 개행 처리
        rows[0].content=nl2br(rows[0].content);
        return res.render('view', {row: rows[0], page: page, userid: req.session.userid, keyword: keyword, searchType: searchType, sort: sort, mode:mode});
    }catch(err){
        console.error(`${idx} 번호글 조회 오류:`, err);
        res.status(400).send('글 조회 오류');
    }
});

// 글 수정
router.route('/edit/:idx')
.get(async (req, res)=>{
    let idx=req.params.idx;
    // 글 조회
    // db 연결
    let dbConn=require('../db/dbConnect');

    try{
        // 해당 글 불러오기
        let sql=`select * from board where idx=?`;
        let [rows]=await dbConn.query(sql, [idx]);
        if (rows.length==0) return res.status(400).send('글이 존재하지 않습니다.');
        // 글 작성자 확인
        if(rows[0].userid!=req.session.userid){
            return res.status(403).send('작성자만 수정할 수 있습니다.');
        }
        return res.render('edit', {row: rows[0]});
    }catch(err){
        console.error(`${idx} 번호글 조회 오류:`, err);
        res.status(400).send('글 조회 오류');
    }
})
.post(async (req, res)=>{
    let idx=req.params.idx;
    // post data 가져오기
    const userid=req.session.userid;
    let {title, content}=req.body;
    if(!title || !content){
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // db 연결
    let dbConn=require('../db/dbConnect');

    try{
        // 글 불러오기
        let sql=`select * from board where idx=?`;
        let [rows]=await dbConn.query(sql, [idx]);
        if (rows.length==0) return res.status(400).send('글이 존재하지 않습니다.');
        // 글 작성자 확인
        if(rows[0].userid!=userid){
            return res.status(403).send('작성자만 수정할 수 있습니다.');
        } 
        // 글 수정 쿼리
        sql=`update board set title=?, content=? where idx=? and userid=?`;
        let [results]=await dbConn.query(sql, [title, content, idx, userid]);
        let page = Number(req.query.page || 0);
        let keyword = req.query.keyword || '';
        let searchType=req.query.searchType || 'title';
        let sort=req.query.sort || 'latest';
        let mode=req.query.mode || 'all';

        if (!Number.isInteger(page) || page < 0) {
            page = 0;
        }
        return res.redirect(`/board/list/${page}?keyword=${encodeURIComponent(keyword)}&searchType=${encodeURIComponent(searchType)}&sort=${encodeURIComponent(sort)}&mode=${encodeURIComponent(mode)}`);
    } catch(err){
        console.error('update 쿼리 오류:', err);
        return res.render('edit_res', {error: true});
    }
});

// 글 삭제
router.route('/del/:idx')
.get(async(req, res)=>{
    let idx=req.params.idx;

    // db 연결
    let dbConn=require('../db/dbConnect');

    try{
        // 해당 글 불러오기
        let sql=`select * from board where idx=?`;
        let [rows]=await dbConn.query(sql, [idx]);

        if(rows.length==0){
            return res.status(400).send('글이 존재하지 않습니다.');
        }
        
        // 글 작성자 확인
        if(rows[0].userid!=req.session.userid){
            return res.status(403).send('작성자만 삭제할 수 있습니다.');
        }
        return res.render('del', {idx: idx});
    }catch(err){
        console.error('글 조회 오류:', err);
        return res.status(400).send('글 조회 오류');
    }
})
.post(async (req, res)=>{
    let idx=req.params.idx;
    // db 연결
    let dbConn=require('../db/dbConnect');
    try{
        let sql=`select * from board where idx=?`;
        let [rows]=await dbConn.query(sql, [idx]);

        // 게시글 존재 여부 확인
        if (rows.length==0){
            return res.status(400).send('글이 존재하지 않습니다.');
        }
        // 작성자 확인
        if (rows[0].userid!=req.session.userid){
            return res.status(403).send('작성자만 삭제할 수 있습니다.');
        }
        // 글 삭제
        sql=`delete from board where idx=? and userid=?`;
        let [results]=await dbConn.query(sql, [idx, req.session.userid]);
        let page = Number(req.query.page || 0);
        let keyword = req.query.keyword || '';
        let searchType=req.query.searchType || 'title';
        let sort=req.query.sort || 'latest';
        let mode=req.query.mode || 'all';
        if (!Number.isInteger(page) || page < 0) {
            page = 0;
        }
        return res.redirect(`/board/list/${page}?keyword=${encodeURIComponent(keyword)}&searchType=${encodeURIComponent(searchType)}&sort=${encodeURIComponent(sort)}&mode=${encodeURIComponent(mode)}`);
    }catch(err){
        console.error('delete 쿼리 오류:', err);
        return res.render('del_res', {error: true});
    }
});

// 모듈 내보내기
module.exports=router;