/* Draft bilingual educational content: clinical/language review required. */
(function(root){
  const regions = [
    ['head','Đầu','Head',50,11,50,11],['neck','Cổ','Neck',50,22,50,22],
    ['r_shoulder','Vai phải','Right shoulder',30,27,70,27],['l_shoulder','Vai trái','Left shoulder',70,27,30,27],
    ['chest','Ngực','Chest',50,34,null,null],['r_chest','Ngực phải','Right chest',39,34,null,null],['l_chest','Ngực trái','Left chest',61,34,null,null],
    ['epigastrium','Thượng vị','Epigastric area',50,42,null,null],['r_upper_abd','Bụng trên phải','Right upper abdomen',39,44,null,null],['l_upper_abd','Bụng trên trái','Left upper abdomen',61,44,null,null],
    ['umbilical','Quanh rốn','Area around the navel',50,48,null,null],['r_lower_abd','Bụng dưới phải','Right lower abdomen',39,52,null,null],['l_lower_abd','Bụng dưới trái','Left lower abdomen',61,52,null,null],
    ['lower_abd','Bụng dưới giữa','Central lower abdomen',50,56,null,null],
    ['r_arm','Cánh tay phải','Right upper arm',21,37,79,37],['l_arm','Cánh tay trái','Left upper arm',79,37,21,37],
    ['r_elbow','Khuỷu tay phải','Right elbow',18,43,82,43],['l_elbow','Khuỷu tay trái','Left elbow',82,43,18,43],
    ['r_forearm','Cẳng tay phải','Right forearm',14,50,86,50],['l_forearm','Cẳng tay trái','Left forearm',86,50,14,50],
    ['r_hand','Bàn tay phải','Right hand',10,59,90,59],['l_hand','Bàn tay trái','Left hand',90,59,10,59],
    ['upper_back','Lưng trên','Upper back',null,null,50,33],['r_flank','Hông lưng phải','Right flank',null,null,65,45],['l_flank','Hông lưng trái','Left flank',null,null,35,45],['lower_back','Thắt lưng','Lower back',null,null,50,48],
    ['r_hip','Hông phải','Right hip',34,57,66,57],['l_hip','Hông trái','Left hip',66,57,34,57],
    ['r_thigh','Đùi phải','Right thigh',40,66,60,66],['l_thigh','Đùi trái','Left thigh',60,66,40,66],
    ['r_knee','Gối phải','Right knee',40,77,60,77],['l_knee','Gối trái','Left knee',60,77,40,77],
    ['r_leg','Cẳng chân phải','Right lower leg',39,85,61,85],['l_leg','Cẳng chân trái','Left lower leg',61,85,39,85],
    ['r_foot','Bàn chân phải','Right foot',38,95,62,95],['l_foot','Bàn chân trái','Left foot',62,95,38,95]
  ].map(([id,vi,en,fx,fy,bx,by])=>({id,vi,en,front:fx===null?null:[fx,fy],back:bx===null?null:[bx,by]}));
  const symptoms=[
    ['headache','Đau đầu','Headache'],['chest_pain','Đau ngực','Chest pain'],['abdominal_pain','Đau bụng','Abdominal pain'],['dyspnea','Khó thở','Shortness of breath'],
    ['fever','Sốt','Fever'],['nausea','Buồn nôn','Nausea'],['dizziness','Chóng mặt','Dizziness'],['cough','Ho','Cough'],
    ['sore_throat','Đau họng','Sore throat'],['back_pain','Đau lưng','Back pain'],['knee_pain','Đau gối','Knee pain'],['fatigue','Mệt mỏi','Fatigue']
  ].map(([id,vi,en],i)=>({id,vi,en,i}));
  const qualities=[['','Chưa xác định','Unknown'],['sharp','Đau nhói','Sharp pain'],['dull','Đau âm ỉ','Dull pain'],['burning','Đau nóng rát','Burning pain'],['cramping','Đau quặn','Cramping pain'],['pressure','Đau tức','Pressure-like pain'],['electric','Đau như điện giật','Electric shock-like pain'],['throbbing','Đau theo nhịp đập','Throbbing pain']];
  const durations=[['','Chưa xác định','Unknown'],['now','Mới xuất hiện','Just started'],['hours','Vài giờ trước','A few hours ago'],['yesterday','Hôm qua','Yesterday'],['days','Vài ngày trước','A few days ago'],['weeks','Vài tuần trước','A few weeks ago'],['months','Vài tháng trước','A few months ago']];
  const phrases=[
    ['intro','Tôi là sinh viên y khoa.','I am a medical student.',false],
    ['permission','Tôi có thể hỏi bác một vài câu về sức khỏe không?','May I ask you a few questions about your health?',true],
    ['location','Bác đau ở đâu?','Where does it hurt?',false],
    ['onset','Bác bắt đầu đau từ khi nào?','When did the pain start?',false],
    ['radiation','Cơn đau có lan sang chỗ khác không?','Does the pain spread anywhere?',true],
    ['movement','Bác có đau hơn khi cử động không?','Does movement make the pain worse?',true],
    ['nausea','Bác có cảm thấy buồn nôn không?','Do you feel nauseous?',true],
    ['fever','Bác có bị sốt không?','Have you had a fever?',true],
    ['surgery','Trước đây bác đã từng phẫu thuật chưa?','Have you had surgery before?',true],
    ['allergy','Bác có biết mình bị dị ứng với thuốc nào không?','Do you know whether you are allergic to any medicines?',true],
    ['meds','Bác có đang sử dụng thuốc nào không?','Are you currently taking any medications?',true],
    ['exam_permission','Tôi có thể khám cho bác dưới sự giám sát của bác sĩ không?','May I examine you under the supervision of a doctor?',true],
    ['breathe','Bác vui lòng hít một hơi thật sâu.','Please take a deep breath.',false],
    ['position','Bác vui lòng nằm ngửa.','Please lie on your back.',false],
    ['press','Khi tôi ấn vào đây, bác có đau không?','Does it hurt when I press here?',true],
    ['confirm','Tôi xin nhắc lại thông tin. Bác có thấy đúng không?','May I repeat the information? Is it correct?',true]
  ].map(([id,vi,en,answerable])=>({id,vi,en,answerable}));
  const answers=[['yes','Có','Yes'],['no','Không','No'],['unknown','Chưa xác định','Unknown'],['unsure','Không chắc','Not sure'],['decline','Không muốn trả lời','Prefer not to answer']];
  root.MediData={regions,symptoms,qualities,durations,phrases,answers};
  if(typeof module!=='undefined')module.exports=root.MediData;
})(typeof window!=='undefined'?window:globalThis);
